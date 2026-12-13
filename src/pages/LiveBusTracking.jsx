// src/pages/LiveBusTracking.jsx
"use strict";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import api from "../api";
import { observeApexMovement } from "../utils/apexMovementTrail";
import {
  appendTrailPoint,
  applyLocationUpdate,
  mergeApexLocations,
  withLiveAge,
} from "../utils/liveBusLocations";
import Swal from "sweetalert2";
import {
  onBusLocationUpdated,
  onBusTripEnded,
  onBusTripStarted,
  onSocketConnected,
  refreshSocketAuth,
} from "../socket";
import "./LiveBusTracking.css";

const GOOGLE_MAPS_API_KEY = String(
  process.env.REACT_APP_GOOGLE_MAPS_API_KEY || "",
).trim();
const GOOGLE_MAP_ID = String(process.env.REACT_APP_GOOGLE_MAP_ID || "").trim();
const DEFAULT_CENTER = { lat: 30.7333, lng: 76.7794 };
const POLL_INTERVAL_MS = 15000;
const AGE_TICK_MS = 5000;
const DEFAULT_FRESH_SECONDS = 120;

let googleMapsPromise = null;

const loadGoogleMaps = () => {
  if (window.google?.maps) return Promise.resolve(window.google);
  if (googleMapsPromise) return googleMapsPromise;

  if (!GOOGLE_MAPS_API_KEY) {
    return Promise.reject(
      new Error(
        "Google Maps API key is missing. Add REACT_APP_GOOGLE_MAPS_API_KEY in the frontend .env file.",
      ),
    );
  }

  googleMapsPromise = new Promise((resolve, reject) => {
    const finish = () => {
      if (window.google?.maps) resolve(window.google);
      else reject(new Error("Google Maps loaded but the Maps library is unavailable."));
    };

    const existing = Array.from(document.scripts).find((script) =>
      String(script.src || "").includes("maps.googleapis.com/maps/api/js"),
    );

    if (existing) {
      existing.addEventListener("load", finish, { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("Failed to load Google Maps.")),
        { once: true },
      );
      return;
    }

    const callbackName = `__liveBusMapReady_${Date.now()}`;
    window[callbackName] = () => {
      try {
        finish();
      } finally {
        delete window[callbackName];
      }
    };

    const params = new URLSearchParams({
      key: GOOGLE_MAPS_API_KEY,
      callback: callbackName,
      loading: "async",
      v: "weekly",
      region: "IN",
      language: "en",
    });

    if (GOOGLE_MAP_ID) params.set("map_ids", GOOGLE_MAP_ID);

    const script = document.createElement("script");
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    script.onerror = () => {
      googleMapsPromise = null;
      reject(new Error("Failed to load Google Maps. Check API restrictions."));
    };
    document.head.appendChild(script);
  });

  return googleMapsPromise;
};

const safeText = (value, fallback = "—") => {
  const text = String(value ?? "").trim();
  return text || fallback;
};

const toNumber = (value, fallback = null) => {
  if (value === null || value === undefined || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return safeText(value);
  return date.toLocaleString("en-IN");
};

const formatAge = (seconds) => {
  if (seconds == null) return "—";
  const value = Number(seconds);
  if (!Number.isFinite(value)) return "—";
  if (value < 60) return `${Math.max(0, Math.round(value))} sec ago`;
  if (value < 3600) return `${Math.round(value / 60)} min ago`;
  return `${Math.round(value / 3600)} hr ago`;
};

const STATUS_META = {
  reported: { label: "Last reported", tone: "info", color: "#0891b2" },
  live: { label: "Live", tone: "success", color: "#198754" },
  stale: { label: "Location Stale", tone: "warning", color: "#f59e0b" },
  waiting_for_location: {
    label: "Waiting for GPS",
    tone: "primary",
    color: "#0d6efd",
  },
  trip_not_started: {
    label: "Trip Not Started",
    tone: "secondary",
    color: "#6c757d",
  },
};

const getStatusMeta = (status) =>
  STATUS_META[status] || STATUS_META.trip_not_started;

const makeMarkerIcon = (color, selected = false) => {
  const size = selected ? 44 : 38;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">
      <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity="0.28"/>
      </filter>
      <circle cx="24" cy="22" r="18" fill="${color}" stroke="#ffffff" stroke-width="3" filter="url(#shadow)"/>
      <path d="M15 17h18l3 7v9h-3a4 4 0 0 1-8 0h-2a4 4 0 0 1-8 0h-3v-9l3-7zm3 2-2 5h16l-2-5H18zm0 11a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm12 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" fill="#ffffff"/>
      <path d="M24 47l-7-9h14l-7 9z" fill="${color}"/>
    </svg>`;

  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: window.google
      ? new window.google.maps.Size(size, size)
      : undefined,
    anchor: window.google
      ? new window.google.maps.Point(size / 2, size)
      : undefined,
  };
};

const normalizeLiveRow = (row) => ({
  ...row,
  bus: row?.bus || {},
  driver: row?.driver || null,
  assigned_students: row?.assigned_students || { pickup: 0, drop: 0 },
  tracking_status: row?.tracking_status || "trip_not_started",
  trip: row?.trip || null,
  location: row?.location
    ? {
        ...row.location,
        latitude: toNumber(row.location.latitude),
        longitude: toNumber(row.location.longitude),
      }
    : null,
});

export default function LiveBusTracking() {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(new Map());
  const trailPolylineRef = useRef(null);
  const trailCasingRef = useRef(null);
  const trailEndpointsRef = useRef([]);
  const trailFittedKeyRef = useRef(null);
  const hasFittedRef = useRef(false);
  const centeredBusIdRef = useRef(null);
  const userPickedBusRef = useRef(false);
  const selectedTripIdRef = useRef(null);

  const [driverBuses, setBuses] = useState([]);
  const [apexBuses, setApexBuses] = useState([]);
  const [apexTrails, setApexTrails] = useState({});
  const [apexRevision, setApexRevision] = useState(0);
  const [apexError, setApexError] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [freshSeconds, setFreshSeconds] = useState(DEFAULT_FRESH_SECONDS);
  // Age driver GPS on a clock tick before merging, so a stale driver feed can
  // fall back to the Apex position.
  const buses = useMemo(
    () =>
      mergeApexLocations(
        driverBuses.map((row) => withLiveAge(row, nowMs, freshSeconds)),
        apexBuses,
      ),
    [driverBuses, apexBuses, nowMs, freshSeconds],
  );
  const [selectedBusId, setSelectedBusId] = useState(null);
  const [trail, setTrail] = useState([]);
  // The trip the trail belongs to: the active trip, or the bus's last completed trip.
  const [trailTrip, setTrailTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [trailLoading, setTrailLoading] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [showAllOnMap, setShowAllOnMap] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchLiveBuses = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);

    try {
      const response = await api.get("/bus-trips/live");
      const list = Array.isArray(response?.data?.buses)
        ? response.data.buses.map(normalizeLiveRow)
        : [];

      setBuses(list);
      const serverFresh = Number(response?.data?.fresh_within_seconds);
      if (Number.isFinite(serverFresh) && serverFresh > 0) setFreshSeconds(serverFresh);
      setLastUpdated(new Date(response?.data?.generated_at || Date.now()));
      setError("");

      setSelectedBusId((current) => {
        if (current && list.some((item) => Number(item.bus?.id) === Number(current))) {
          return current;
        }

        const firstLive = list.find((item) => item.tracking_status === "live");
        return firstLive?.bus?.id || list[0]?.bus?.id || null;
      });
    } catch (requestError) {
      console.error("Live bus fetch error:", requestError);
      setError(
        requestError?.response?.data?.error ||
          requestError?.response?.data?.message ||
          "Failed to load live bus locations.",
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveBuses();
  }, [fetchLiveBuses]);

  useEffect(() => {
    if (process.env.REACT_APP_APEX_GPS_ENABLED !== "true") return undefined;
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const { data } = await api.get("/apex-gps/locations", { timeout: 20000 });
        if (data?.state !== "connected" || !Array.isArray(data.buses)) throw new Error("Unavailable");
        if (active) {
          setApexBuses(data.buses);
          setApexError("");
          setApexTrails(previous => {
            const next = {};
            for (const bus of data.buses) {
              if (bus.status === "available") {
                next[bus.id] = observeApexMovement(previous[bus.id], bus.location);
              }
            }
            return next;
          });
        }
      } catch (err) {
        if (active) {
          setApexBuses([]);
          setApexTrails({});
          setApexError([403, 404].includes(err?.response?.status)
            ? "Apex Secure tracking is not enabled for this account or workspace."
            : "Apex Secure locations are unavailable. Driver GPS remains available.");
        }
      } finally { pending = false; }
    };
    refresh();
    const timer = autoRefresh ? window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 60000) : null;
    return () => { active = false; if (timer) window.clearInterval(timer); };
  }, [autoRefresh, apexRevision]);


  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), AGE_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!autoRefresh) return undefined;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchLiveBuses({ silent: true });
      }
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [autoRefresh, fetchLiveBuses]);

  useEffect(() => {
    refreshSocketAuth();

    const offStarted = onBusTripStarted(() => {
      fetchLiveBuses({ silent: true });
    });

    const offEnded = onBusTripEnded(() => {
      fetchLiveBuses({ silent: true });
    });

    const offLocation = onBusLocationUpdated((payload) => {
      if (!Number(payload?.busId)) return;
      setBuses((current) => current.map((item) => applyLocationUpdate(item, payload)));
      if (Number(payload.tripId) === Number(selectedTripIdRef.current)) {
        setTrail((current) => appendTrailPoint(current, payload));
      }
      setNowMs(Date.now());
      setLastUpdated(new Date());
    });

    // Catch up on anything missed while the socket was disconnected.
    const offConnected = onSocketConnected(() => {
      fetchLiveBuses({ silent: true });
    });

    return () => {
      offStarted();
      offEnded();
      offLocation();
      offConnected();
    };
  }, [fetchLiveBuses]);

  useEffect(() => {
    let cancelled = false;

    const initialize = async () => {
      try {
        await loadGoogleMaps();
        if (cancelled || !mapContainerRef.current) return;

        const options = {
          center: DEFAULT_CENTER,
          zoom: 12,
          streetViewControl: false,
          fullscreenControl: true,
          mapTypeControl: true,
          clickableIcons: false,
        };

        if (GOOGLE_MAP_ID) options.mapId = GOOGLE_MAP_ID;

        mapRef.current = new window.google.maps.Map(
          mapContainerRef.current,
          options,
        );
        setMapReady(true);
        setMapError("");
      } catch (initializationError) {
        console.error("Live map initialization error:", initializationError);
        setMapError(initializationError?.message || "Could not load Google Maps.");
      }
    };

    initialize();

    return () => {
      cancelled = true;
      markersRef.current.forEach((marker) => marker.setMap(null));
      markersRef.current.clear();
      trailPolylineRef.current?.setMap(null);
      trailPolylineRef.current = null;
      trailCasingRef.current?.setMap(null);
      trailCasingRef.current = null;
      trailEndpointsRef.current.forEach((marker) => marker.setMap(null));
      trailEndpointsRef.current = [];
      mapRef.current = null;
    };
  }, []);

  const filteredBuses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return buses.filter((item) => {
      const statusMatches =
        statusFilter === "all" || item.tracking_status === statusFilter;

      if (!statusMatches) return false;
      if (!query) return true;

      const haystack = [
        item.bus?.bus_no,
        item.bus?.reg_no,
        item.driver?.name,
        item.driver?.username,
        item.driver?.phone,
      ]
        .map((value) => String(value || "").toLowerCase())
        .join(" ");

      return haystack.includes(query);
    });
  }, [buses, search, statusFilter]);

  const selectedBus = useMemo(
    () =>
      buses.find((item) => Number(item.bus?.id) === Number(selectedBusId)) ||
      null,
    [buses, selectedBusId],
  );

  // By default the map shows only the selected bus; "Show all buses" restores
  // the fleet overview.
  const mapBuses = useMemo(
    () => (showAllOnMap ? filteredBuses : selectedBus ? [selectedBus] : []),
    [showAllOnMap, filteredBuses, selectedBus],
  );

  const selectedHasLocation =
    toNumber(selectedBus?.location?.latitude) !== null &&
    toNumber(selectedBus?.location?.longitude) !== null;

  // Until the user picks a bus, prefer one that can actually be shown on the map.
  useEffect(() => {
    if (userPickedBusRef.current || selectedHasLocation) return;
    const hasLocation = (item) =>
      toNumber(item.location?.latitude) !== null &&
      toNumber(item.location?.longitude) !== null;
    const candidate =
      buses.find((item) => item.tracking_status === "live" && hasLocation(item)) ||
      buses.find(hasLocation);
    if (candidate) setSelectedBusId(Number(candidate.bus?.id));
  }, [buses, selectedHasLocation]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !window.google?.maps) return;

    const visibleIds = new Set();
    const bounds = new window.google.maps.LatLngBounds();
    let markerCount = 0;

    mapBuses.forEach((item) => {
      const busId = Number(item.bus?.id);
      const latitude = toNumber(item.location?.latitude);
      const longitude = toNumber(item.location?.longitude);
      if (!busId || latitude === null || longitude === null) return;

      visibleIds.add(busId);
      markerCount += 1;

      const position = { lat: latitude, lng: longitude };
      const meta = getStatusMeta(item.tracking_status);
      const selected = Number(selectedBusId) === busId;
      let marker = markersRef.current.get(busId);

      if (!marker) {
        marker = new window.google.maps.Marker({
          map: mapRef.current,
          position,
          title: `${safeText(item.bus?.bus_no, `Bus ${busId}`)} - ${safeText(item.driver?.name, "Driver")}`,
          icon: makeMarkerIcon(meta.color, selected),
          zIndex: selected ? 1000 : 100,
        });
        marker.addListener("click", () => {
          userPickedBusRef.current = true;
          setSelectedBusId(busId);
        });
        markersRef.current.set(busId, marker);
      } else {
        marker.setMap(mapRef.current);
        marker.setPosition(position);
        marker.setTitle(
          `${safeText(item.bus?.bus_no, `Bus ${busId}`)} - ${safeText(item.driver?.name, "Driver")}`,
        );
        marker.setIcon(makeMarkerIcon(meta.color, selected));
        marker.setZIndex(selected ? 1000 : 100);
      }

      bounds.extend(position);
    });

    markersRef.current.forEach((marker, busId) => {
      if (!visibleIds.has(busId)) marker.setMap(null);
    });

    if (showAllOnMap) {
      centeredBusIdRef.current = null;
      if (markerCount > 0 && !hasFittedRef.current) {
        mapRef.current.fitBounds(bounds, 70);
        hasFittedRef.current = true;
      }
      return;
    }

    // Centre once per selection, so manual panning isn't undone by each GPS update.
    hasFittedRef.current = false;
    const busId = Number(selectedBus?.bus?.id) || null;
    if (markerCount > 0 && centeredBusIdRef.current !== busId) {
      mapRef.current.panTo(bounds.getCenter());
      mapRef.current.setZoom(16);
      centeredBusIdRef.current = busId;
    }
  }, [mapBuses, mapReady, selectedBusId, selectedBus, showAllOnMap]);

  selectedTripIdRef.current = selectedBus?.trip?.id ?? null;

  const selectedTrailBusId = Number(selectedBus?.bus?.id) || null;
  const selectedActiveTripId = selectedBus?.trip?.id ?? null;

  const usesApex = selectedBus?.location?.source === "apex";
  const apexMovement = usesApex ? apexTrails[selectedTrailBusId] : null;
  const displayedTrail = useMemo(() => usesApex ? (apexMovement?.points || []) : trail, [usesApex, apexMovement, trail]);
  const displayedTrip = useMemo(() => usesApex ? (apexMovement ? {
    id: `apex-${selectedTrailBusId}-${apexMovement.id}`,
    isActive: !apexMovement.stopped,
  } : null) : trailTrip, [usesApex, apexMovement, selectedTrailBusId, trailTrip]);

  // Active trip -> its live trail. No active trip -> the most recent completed
  // trip that recorded GPS, so the route the bus last covered is still visible.
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!selectedTrailBusId || usesApex) {
        setTrailLoading(false);
        setTrail([]);
        setTrailTrip(null);
        return;
      }

      setTrailLoading(true);
      try {
        let trip = null;
        if (selectedActiveTripId) {
          trip = { id: selectedActiveTripId, isActive: true };
        } else {
          const { data } = await api.get("/bus-trips/history", {
            params: { bus_id: selectedTrailBusId, status: "completed", limit: 5 },
          });
          const recent = Array.isArray(data?.trips) ? data.trips : [];
          const withGps = recent.find((item) => item.latest_latitude != null);
          trip = withGps ? { ...withGps, isActive: false } : null;
        }

        if (!trip) {
          if (!cancelled) {
            setTrail([]);
            setTrailTrip(null);
          }
          return;
        }

        const { data } = await api.get(`/bus-trips/${trip.id}/locations`, {
          params: { limit: 1000 },
        });
        if (cancelled) return;
        setTrail(Array.isArray(data?.locations) ? data.locations : []);
        setTrailTrip({ ...(data?.trip || {}), ...trip });
      } catch (trailError) {
        console.error("Trip trail error:", trailError);
        if (!cancelled) {
          setTrail([]);
          setTrailTrip(null);
        }
      } finally {
        if (!cancelled) setTrailLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [selectedTrailBusId, selectedActiveTripId, usesApex]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !window.google?.maps) return;
    const { maps } = window.google;

    const path = displayedTrail
      .map((point) => ({
        lat: toNumber(point.latitude),
        lng: toNumber(point.longitude),
      }))
      .filter((point) => point.lat !== null && point.lng !== null);

    trailEndpointsRef.current.forEach((marker) => marker.setMap(null));
    trailEndpointsRef.current = [];

    if (path.length < 2) {
      trailPolylineRef.current?.setMap(null);
      trailPolylineRef.current = null;
      trailCasingRef.current?.setMap(null);
      trailCasingRef.current = null;
      return;
    }

    const isLastTrip = displayedTrip && !displayedTrip.isActive;
    const color = isLastTrip ? "#7c3aed" : "#0d6efd";
    const arrow = {
      icon: {
        path: maps.SymbolPath.FORWARD_OPEN_ARROW,
        scale: 2.5,
        strokeColor: "#ffffff",
        strokeWeight: 2,
      },
      offset: "40px",
      repeat: "90px",
    };

    if (!trailCasingRef.current) {
      trailCasingRef.current = new maps.Polyline({
        geodesic: true,
        strokeColor: "#ffffff",
        strokeOpacity: 0.95,
        strokeWeight: 10,
        zIndex: 40,
        map: mapRef.current,
      });
    }
    if (!trailPolylineRef.current) {
      trailPolylineRef.current = new maps.Polyline({
        geodesic: true,
        strokeOpacity: 0.9,
        strokeWeight: 6,
        zIndex: 50,
        map: mapRef.current,
      });
    }
    trailCasingRef.current.setPath(path);
    trailPolylineRef.current.setPath(path);
    trailPolylineRef.current.setOptions({ strokeColor: color, icons: [arrow] });

    const endpoint = (position, fill, title) =>
      new maps.Marker({
        map: mapRef.current,
        position,
        title,
        zIndex: 60,
        icon: {
          path: maps.SymbolPath.CIRCLE,
          scale: 7,
          fillColor: fill,
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 3,
        },
      });
    trailEndpointsRef.current = [
      endpoint(path[0], "#16a34a", "Trip start"),
      ...(isLastTrip ? [endpoint(path[path.length - 1], "#dc2626", "Trip end")] : []),
    ];

    // Frame the whole route once per trip; later live points don't refit.
    const key = displayedTrip?.id ?? null;
    if (key !== null && trailFittedKeyRef.current !== key) {
      const bounds = new maps.LatLngBounds();
      path.forEach((point) => bounds.extend(point));
      mapRef.current.fitBounds(bounds, 70);
      trailFittedKeyRef.current = key;
    }
  }, [displayedTrail, displayedTrip, mapReady]);

  const focusBus = (item) => {
    const busId = Number(item.bus?.id);
    userPickedBusRef.current = true;
    setSelectedBusId(busId || null);

    const latitude = toNumber(item.location?.latitude);
    const longitude = toNumber(item.location?.longitude);
    if (mapRef.current && latitude !== null && longitude !== null) {
      mapRef.current.panTo({ lat: latitude, lng: longitude });
      mapRef.current.setZoom(16);
    }
  };

  const stats = useMemo(() => {
    const result = {
      total: buses.length,
      live: 0,
      stale: 0,
      waiting: 0,
      notStarted: 0,
      reported: 0,
    };

    buses.forEach((item) => {
      if (item.tracking_status === "live") result.live += 1;
      else if (item.tracking_status === "stale") result.stale += 1;
      else if (item.tracking_status === "waiting_for_location") result.waiting += 1;
      else if (item.tracking_status === "reported") result.reported += 1;
      else result.notStarted += 1;
    });

    return result;
  }, [buses]);

  const copyCoordinates = async () => {
    const latitude = selectedBus?.location?.latitude;
    const longitude = selectedBus?.location?.longitude;
    if (latitude == null || longitude == null) return;

    try {
      await navigator.clipboard.writeText(`${latitude}, ${longitude}`);
      Swal.fire({
        icon: "success",
        title: "Copied",
        text: "Bus coordinates copied.",
        timer: 1000,
        showConfirmButton: false,
      });
    } catch {
      Swal.fire("Coordinates", `${latitude}, ${longitude}`, "info");
    }
  };

  return (
    <div className="lbt-page">
      <div className="lbt-header">
        <div>
          <h2>Live Bus Tracking</h2>
          <p>
            View every bus assigned to a driver, its active trip, and the latest
            GPS location.
          </p>
        </div>

        <div className="lbt-header-actions">
          <label className="lbt-auto-refresh">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(event) => setAutoRefresh(event.target.checked)}
            />
            Auto refresh
          </label>
          <label className="lbt-auto-refresh">
            <input
              type="checkbox"
              checked={showAllOnMap}
              onChange={(event) => setShowAllOnMap(event.target.checked)}
            />
            Show all buses on map
          </label>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => { fetchLiveBuses(); setApexRevision(value => value + 1); }}
            disabled={loading}
          >
            <i className="bi bi-arrow-clockwise me-1" />
            Refresh
          </button>
        </div>
      </div>

      <div className="lbt-stats">
        <div className="lbt-stat"><span>Total Assigned</span><b>{stats.total}</b></div>
        <div className="lbt-stat live"><span>Live</span><b>{stats.live}</b></div>
        <div className="lbt-stat stale"><span>Stale</span><b>{stats.stale}</b></div>
        <div className="lbt-stat waiting"><span>Waiting GPS</span><b>{stats.waiting}</b></div>
        <div className="lbt-stat idle"><span>Not Started</span><b>{stats.notStarted}</b></div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {apexError && <div className="alert alert-warning" role="status">{apexError}</div>}
      {apexBuses.length > 0 && <p className="small text-muted">Apex Secure: {stats.reported} last reported locations. Refreshes every minute when auto refresh is enabled; provider timezone and freshness are unconfirmed.</p>}

      <div className="lbt-layout">
        <aside className="lbt-sidebar-panel">
          <div className="lbt-filters">
            <input
              type="search"
              className="form-control"
              placeholder="Search bus, driver or phone…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <select
              className="form-select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All tracking statuses</option>
              <option value="live">Live</option>
              <option value="reported">Last reported (Apex Secure)</option>
              <option value="stale">Location stale</option>
              <option value="waiting_for_location">Waiting for GPS</option>
              <option value="trip_not_started">Trip not started</option>
            </select>
          </div>

          <div className="lbt-list-meta">
            <span>{filteredBuses.length} buses</span>
            <span>{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString("en-IN")}` : "—"}</span>
          </div>

          <div className="lbt-bus-list">
            {loading && !buses.length ? (
              <div className="lbt-empty">Loading assigned buses…</div>
            ) : filteredBuses.length ? (
              filteredBuses.map((item) => {
                const busId = Number(item.bus?.id);
                const selected = Number(selectedBusId) === busId;
                const meta = getStatusMeta(item.tracking_status);

                return (
                  <button
                    type="button"
                    key={busId}
                    className={`lbt-bus-card ${selected ? "selected" : ""}`}
                    onClick={() => focusBus(item)}
                  >
                    <div className="lbt-bus-card-top">
                      <div>
                        <strong>{safeText(item.bus?.bus_no, `Bus ${busId}`)}</strong>
                        <small>{safeText(item.bus?.reg_no)}</small>
                      </div>
                      <span className={`badge text-bg-${meta.tone}`}>{meta.label}</span>
                    </div>
                    <div className="lbt-driver-line">
                      <i className="bi bi-person-badge" />
                      <span>{safeText(item.driver?.name, "Driver not available")}</span>
                    </div>
                    <div className="lbt-card-bottom">
                      <span>
                        {item.trip
                          ? `${safeText(item.trip.trip_type).toUpperCase()} trip`
                          : "No active trip"}
                      </span>
                      <span>{item.location?.source === "apex" ? "Apex Secure" : formatAge(item.location?.age_seconds)}</span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="lbt-empty">No buses match the selected filters.</div>
            )}
          </div>
        </aside>

        <main className="lbt-map-panel">
          <div className="lbt-map" ref={mapContainerRef} />

          {mapError && (
            <div className="lbt-map-message error">
              <strong>Map unavailable</strong>
              <span>{mapError}</span>
            </div>
          )}

          {mapReady && !mapError && !showAllOnMap && selectedBus && !selectedHasLocation && (
            <div className="lbt-map-message">
              <strong>{safeText(selectedBus.bus?.bus_no, "This bus")}</strong>
              <span>No GPS location is available for this bus yet.</span>
            </div>
          )}

          {!mapReady && !mapError && (
            <div className="lbt-map-message">
              <span className="spinner-border spinner-border-sm" />
              <span>Loading map…</span>
            </div>
          )}

          <div className="lbt-legend">
            {Object.entries(STATUS_META).map(([key, meta]) => (
              <span key={key}>
                <i style={{ background: meta.color }} />
                {meta.label}
              </span>
            ))}
            <span>
              <i className="lbt-trail-swatch" />
              Last route
            </span>
          </div>
        </main>

        <aside className="lbt-detail-panel">
          {selectedBus ? (
            <>
              <div className="lbt-detail-title">
                <div>
                  <span>Selected Bus</span>
                  <h3>{safeText(selectedBus.bus?.bus_no, `Bus ${selectedBus.bus?.id}`)}</h3>
                  <p>{safeText(selectedBus.bus?.reg_no)}</p>
                </div>
                <span className={`badge text-bg-${getStatusMeta(selectedBus.tracking_status).tone}`}>
                  {getStatusMeta(selectedBus.tracking_status).label}
                </span>
              </div>

              <div className="lbt-detail-section">
                <h4>Driver</h4>
                <dl>
                  <div><dt>Name</dt><dd>{safeText(selectedBus.driver?.name)}</dd></div>
                  <div><dt>Phone</dt><dd>{safeText(selectedBus.driver?.phone)}</dd></div>
                  <div><dt>Licence</dt><dd>{safeText(selectedBus.driver?.license_no)}</dd></div>
                </dl>
              </div>

              <div className="lbt-detail-section">
                <h4>Active Trip</h4>
                <dl>
                  <div><dt>Type</dt><dd>{safeText(selectedBus.trip?.trip_type).toUpperCase()}</dd></div>
                  <div><dt>Started</dt><dd>{formatDateTime(selectedBus.trip?.started_at)}</dd></div>
                  <div><dt>Pickup Students</dt><dd>{selectedBus.assigned_students?.pickup || 0}</dd></div>
                  <div><dt>Drop Students</dt><dd>{selectedBus.assigned_students?.drop || 0}</dd></div>
                </dl>
              </div>

              {!usesApex && trailTrip && !trailTrip.isActive && (
                <div className="lbt-detail-section">
                  <h4>
                    <i className="lbt-trail-swatch" /> Last Route
                  </h4>
                  <dl>
                    <div><dt>Type</dt><dd>{safeText(trailTrip.trip_type).toUpperCase()}</dd></div>
                    <div><dt>Started</dt><dd>{formatDateTime(trailTrip.started_at)}</dd></div>
                    <div><dt>Ended</dt><dd>{formatDateTime(trailTrip.ended_at)}</dd></div>
                    <div><dt>GPS Points</dt><dd>{trail.length}</dd></div>
                  </dl>
                </div>
              )}

              {usesApex && <div className="lbt-detail-section">
                <h4>APEX observed path</h4>
                <p>{apexMovement?.stopped ? "Stopped for 30+ minutes — last path highlighted." : displayedTrail.length > 1 ? "Movement path highlighted." : "Waiting for movement and new GPS reports…"}</p>
                <p className="small text-muted">Collected while this page is open; cleared on reload. Lines connect sampled locations and may not follow every road. Blue: current path. Purple: completed path.</p>
              </div>}

              <div className="lbt-detail-section">
                <h4>Latest GPS</h4>
                <dl>
                  <div><dt>Source</dt><dd>{selectedBus.location?.source === "apex" ? "Apex Secure" : selectedBus.location ? "Driver GPS" : "—"}</dd></div>
                  <div><dt>Updated</dt><dd>{selectedBus.location?.source === "apex" ? `${selectedBus.location.reportedAt || "Unknown"} (provider time)` : formatDateTime(selectedBus.location?.recorded_at)}</dd></div>
                  {selectedBus.location?.source === "apex" && <><div><dt>Speed</dt><dd>{selectedBus.location.speed == null ? "—" : `${selectedBus.location.speed} km/h`}</dd></div><div><dt>Ignition</dt><dd>{selectedBus.location.ignition}</dd></div></>}
                  {selectedBus.location?.source !== "apex" && selectedBus.location?.speed_kmh != null && <div><dt>Speed</dt><dd>{`${Math.round(selectedBus.location.speed_kmh)} km/h`}</dd></div>}
                  <div><dt>Age</dt><dd>{formatAge(selectedBus.location?.age_seconds)}</dd></div>
                  <div><dt>Accuracy</dt><dd>{selectedBus.location?.accuracy_meters != null ? `${Math.round(selectedBus.location.accuracy_meters)} m` : "—"}</dd></div>
                  <div><dt>Trail Points</dt><dd>{!usesApex && trailLoading ? "Loading…" : displayedTrail.length}</dd></div>
                </dl>

                {selectedBus.location ? (
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm w-100"
                    onClick={copyCoordinates}
                  >
                    Copy coordinates
                  </button>
                ) : (
                  <div className="lbt-no-location">No GPS location is available for this bus yet.</div>
                )}
              </div>
            </>
          ) : (
            <div className="lbt-empty">Select a bus to view driver and trip details.</div>
          )}
        </aside>
      </div>
    </div>
  );
}