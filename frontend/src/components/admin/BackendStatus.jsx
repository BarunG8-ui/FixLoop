
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  XCircle,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";

import { checkBackendHealth } from "../../services/healthService";
import "./BackendStatus.css";

export default function BackendStatus() {
  const [status, setStatus] = useState("checking");
  const [details, setDetails] = useState(null);

  async function verifyConnection() {
    setStatus("checking");

    try {
      const data = await checkBackendHealth();
      setDetails(data);
      setStatus(data.success ? "connected" : "disconnected");
    } catch (error) {
      console.error("Backend health check failed:", error);
      setDetails(null);
      setStatus("disconnected");
    }
  }

  useEffect(() => {
    verifyConnection();
  }, []);

  return (
    <section className={`backend-status backend-${status}`}>
      <div className="backend-status-icon">
        {status === "checking" && <LoaderCircle size={20} />}
        {status === "connected" && <CheckCircle2 size={20} />}
        {status === "disconnected" && <XCircle size={20} />}
      </div>

      <div className="backend-status-content">
        <strong>
          {status === "checking" && "Checking system connection"}
          {status === "connected" && "All systems operational"}
          {status === "disconnected" && "Backend connection unavailable"}
        </strong>

        <span>
          {status === "checking" && "Connecting to FixLoop API..."}
          {status === "connected" &&
            `API connected · Database ${details.database}`}
          {status === "disconnected" &&
            "Unable to communicate with the backend server."}
        </span>
      </div>

      <button
        type="button"
        className="backend-refresh"
        onClick={verifyConnection}
        disabled={status === "checking"}
        aria-label="Refresh backend status"
        title="Refresh connection"
      >
        <RefreshCw size={17} />
      </button>
    </section>
  );
}
