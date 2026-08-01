import { useEffect, useMemo, useState } from "react";
import { Delete, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@nizamhq/ui";

function qrCells(token: string): boolean[] {
  return Array.from({ length: 121 }, (_, index) => {
    const code = token.charCodeAt(index % token.length) + index * 17;
    return code % 3 !== 0;
  });
}

export function KioskPanel() {
  const [pin, setPin] = useState("");
  const [epoch, setEpoch] = useState(() => Math.floor(Date.now() / 30_000));
  const [message, setMessage] = useState("Ready for a rotating QR or staff PIN.");
  useEffect(() => {
    const timer = window.setInterval(() => setEpoch(Math.floor(Date.now() / 30_000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const token = useMemo(() => `PDK-${epoch.toString(36).toUpperCase()}-ARO`, [epoch]);
  const cells = useMemo(() => qrCells(token), [token]);

  function submitPin() {
    if (pin.length !== 6) {
      setMessage("Enter the full six-digit staff PIN.");
      return;
    }
    setMessage(
      "PIN accepted for pilot validation. Identity confirmation is required on a live kiosk."
    );
    setPin("");
  }

  return (
    <section className="kiosk-panel" aria-labelledby="kiosk-title">
      <div className="kiosk-copy">
        <span className="eyebrow">Registered kiosk</span>
        <h2 id="kiosk-title">Arooj Campus reception</h2>
        <p>
          Tokens rotate every 30 seconds. The server validates branch, expiry, device registration,
          and replay protection before accepting an event.
        </p>
        <div className="kiosk-assurance">
          <ShieldCheck size={17} /> No biometric templates are stored.
        </div>
      </div>
      <div className="rotating-qr" aria-label={`Rotating attendance token ${token}`}>
        <div className="qr-grid">
          {cells.map((active, index) => (
            <span className={active ? "is-active" : ""} key={index} />
          ))}
        </div>
        <strong>{token}</strong>
        <small>
          <RefreshCw size={13} /> Rotates automatically
        </small>
      </div>
      <div className="pin-pad">
        <div className="pin-display" aria-label={`${pin.length} of 6 digits entered`}>
          {Array.from({ length: 6 }, (_, index) => (
            <span className={index < pin.length ? "is-filled" : ""} key={index} />
          ))}
        </div>
        <div className="pin-grid">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
            <button
              key={digit}
              onClick={() => setPin((value) => `${value}${digit}`.slice(0, 6))}
              type="button"
            >
              {digit}
            </button>
          ))}
          <button
            aria-label="Delete last digit"
            onClick={() => setPin((value) => value.slice(0, -1))}
            type="button"
          >
            <Delete size={18} />
          </button>
          <button onClick={() => setPin((value) => `${value}0`.slice(0, 6))} type="button">
            0
          </button>
          <Button onClick={submitPin} size="compact">
            Confirm
          </Button>
        </div>
        <p role="status">{message}</p>
      </div>
    </section>
  );
}
