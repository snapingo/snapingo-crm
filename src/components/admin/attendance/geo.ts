/** Reads the device location once. Rejects with a plain sentence the person can act on. */
export function readPosition(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("This browser cannot share its location."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? "Location is blocked. Allow location for this site in the browser, then try again."
              : e.code === e.TIMEOUT
                ? "Getting your location took too long. Move near a window and try again."
                : "Could not read your location. Turn on GPS and try again.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}

export function positionForm(pos: { lat: number; lng: number; accuracy: number } | null, extra: Record<string, string> = {}) {
  const fd = new FormData();
  if (pos) {
    fd.set("lat", String(pos.lat));
    fd.set("lng", String(pos.lng));
    fd.set("accuracy", String(pos.accuracy));
  }
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return fd;
}
