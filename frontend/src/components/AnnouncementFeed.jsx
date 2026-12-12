import { useCallback, useEffect, useRef, useState } from "react";
import { getActiveAnnouncements } from "../services/announcementService";
import { connectSocket } from "../services/socket";
import "./AnnouncementFeed.css";

export default function AnnouncementFeed() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const handled = useRef(new Set());
  const load = useCallback(async () => {
    try {
      const result = await getActiveAnnouncements();
      setItems(result.data?.announcements || []);
    } catch { setItems([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    const socket = connectSocket(localStorage.getItem("fixloop_token"));
    if (!socket) return undefined;
    const onAnnouncement = (payload) => {
      const notificationId = payload?.notificationId || payload?.eventId;
      if (notificationId && handled.current.has(notificationId)) return;
      if (notificationId) {
        handled.current.add(notificationId);
        if (handled.current.size > 200) handled.current.clear();
      }
      setNotice(`Announcement ${payload?.title || "updated"}.`);
      load();
    };
    const onEvent = (payload) => {
      const notificationId = payload?.notificationId || payload?.eventId;
      if (notificationId && handled.current.has(notificationId)) return;
      if (notificationId) {
        handled.current.add(notificationId);
        if (handled.current.size > 200) handled.current.clear();
      }
      setNotice(`Event ${payload?.title || "updated"}: ${String(payload?.status || "updated").replaceAll("_", " ")}.`);
    };
    ["announcement:published", "announcement:updated"].forEach((name) => socket.on(name, onAnnouncement));
    ["event:approved", "event:rejected", "event:updated"].forEach((name) => socket.on(name, onEvent));
    return () => {
      ["announcement:published", "announcement:updated"].forEach((name) => socket.off(name, onAnnouncement));
      ["event:approved", "event:rejected", "event:updated"].forEach((name) => socket.off(name, onEvent));
    };
  }, [load]);

  return <section className="announcement-feed" aria-labelledby="announcement-feed-title">
    <div className="announcement-feed-heading"><div><span>UPDATES</span><h2 id="announcement-feed-title">Announcements</h2></div><button onClick={load} disabled={loading}>Refresh</button></div>
    {notice && <p className="announcement-live-notice" role="status">{notice}</p>}
    {loading ? <p>Loading announcements…</p> : items.length === 0 ? <p>No active announcements for your account.</p> : <div className="announcement-feed-list">{items.map((item) => <article key={item._id}><h3>{item.title}</h3><p>{item.message}</p>{item.department?.name && <small>{item.department.name}</small>}</article>)}</div>}
  </section>;
}
