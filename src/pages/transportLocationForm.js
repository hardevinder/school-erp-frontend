// Address text and coordinates describe one location. Editing the text must
// invalidate the previous point; map selection supplies a fresh pair together.
export const updateTransportLocationField = (previous, field, value, sameAsPickup) => {
  const next = { ...previous, [field]: value };
  if ((field === "pickupAddress" || field === "dropAddress") && value !== previous[field]) {
    const prefix = field === "pickupAddress" ? "pickup" : "drop";
    next[`${prefix}Latitude`] = null;
    next[`${prefix}Longitude`] = null;
  }
  if (sameAsPickup && ["pickupAddress", "pickupLatitude", "pickupLongitude"].includes(field)) {
    next.dropAddress = next.pickupAddress;
    next.dropLatitude = next.pickupLatitude;
    next.dropLongitude = next.pickupLongitude;
  }
  return next;
};
