'use strict';

self.onmessage = async (e) => {
  const { id, blob } = e.data || {};
  try {
    const bmp = await createImageBitmap(blob);
    self.postMessage({ id, bmp }, [bmp]);
  } catch (err) {
    self.postMessage({ id, err: String(err && err.message ? err.message : err) });
  }
};
