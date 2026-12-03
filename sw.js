const CACHE_NAME = 'stock-box-os-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

// ดึงข้อมูลสดจาก Network เป็นหลัก (เพื่อให้ข้อมูล Supabase เป็นเรียลไทม์เสมอ)
self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});