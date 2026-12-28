// Service worker cho trang đếm ngược.
//
// CHIẾN LƯỢC: MẠNG TRƯỚC, cache chỉ để dự phòng.
//
// Dự án này từng dùng cache-first và đã trả giá: bản sửa đẩy lên rồi mà máy
// người dùng vẫn chạy bản cũ, sửa mãi không thấy đổi vì service worker cứ
// đưa bản trong cache ra. Trang đếm ngược nhẹ, tải lại tốn vài KB, nên ưu
// tiên LUÔN ĐÚNG hơn là nhanh hơn vài chục mili giây.
//
// Đổi bất cứ file nào trong SHELL thì phải tăng CACHE_VERSION, nếu không
// cache cũ vẫn nằm đó và bản mới không bao giờ tới được máy đã cài app.
const CACHE_VERSION = "pick-countdown-v1";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", event => {
  // Nạp sẵn để lần sau mất mạng vẫn mở được. Lỗi ở đây không được phép làm
  // hỏng việc cài: thà không có cache còn hơn service worker chết hẳn.
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(c => c.addAll(SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  // Các app cùng tài khoản GitHub dùng chung kho cache: chỉ xóa cache cũ của CHÍNH app này.
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => /^pick-countdown-v/.test(k) && k !== CACHE_VERSION).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;

  // Chỉ lo GET cùng nguồn. Trang này không gọi API nào, nên gặp thứ khác thì
  // để trình duyệt tự xử, đừng chen vào.
  if (req.method !== "GET") return;
  if (new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then(res => {
        // Chỉ cache bản trả về lành lặn; cache nhầm trang lỗi 404 thì lần sau
        // mất mạng sẽ mở ra đúng trang lỗi đó.
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        // Mất mạng: lấy bản đã lưu. Điều hướng thì luôn về index.html, vì
        // link chia sẻ có kèm ?t=... nên URL không bao giờ khớp cache y hệt.
        caches.match(req).then(hit =>
          hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined)
        )
      )
  );
});
