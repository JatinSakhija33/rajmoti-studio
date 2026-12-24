import { useEffect, useRef, useState, type FormEvent } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { TurnstileCheck } from "@/features/catalogue/TurnstileCheck";
import { UpiQrCode } from "@/components/UpiQrCode";
import { formatPrice, whatsappLink } from "@/lib/site";
import type { SessionPackage } from "@/lib/session-catalogue";

export type { SessionPackage };
export type BookingLink = { id: string; token: string };
type Slot = { id: string; label: string };
type BookingStatus = {
  status: "requested" | "confirmed" | "closed" | "completed";
  reference?: string;
  date?: string;
  time?: string;
  payment?: { amountPaise: number; upiUri: string; payeeVpa: string; beneficiaryName: string } | null;
};

export function SessionBooking({ item, gown, receipt, onReceipt, onClose }: {
  item?: SessionPackage;
  gown: boolean;
  receipt?: BookingLink;
  onReceipt: (receipt: BookingLink) => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!(item || receipt)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="session-drawer">
        <SheetTitle>{receipt ? "Your session booking" : item?.name}</SheetTitle>
        <SheetDescription>{receipt ? "Private status and payment instructions" : "Request a date and tell us what you have in mind."}</SheetDescription>
        {receipt ? <BookingReceipt receipt={receipt} /> : item && <BookingForm key={item.id} item={item} gown={gown} onReceipt={onReceipt} />}
      </SheetContent>
    </Sheet>
  );
}

function BookingForm({ item, gown, onReceipt }: {
  item: SessionPackage; gown: boolean; onReceipt: (link: BookingLink) => void;
}) {
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slot, setSlot] = useState("");
  const [siteKey, setSiteKey] = useState("");
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [widget, setWidget] = useState(0);
  const requestId = useRef(crypto.randomUUID());
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone:"Asia/Kolkata", dateStyle:"short" }).format(new Date());
  const total = item.price + (gown ? item.gownPrice ?? 0 : 0);
  const [themes,setThemes] = useState("");
  const fallback = whatsappLink(`Hello Rajmoti Studio, I’d like to book ${item.name} (${formatPrice(total)})${date ? " on "+date : ""}${themes ? ". Theme ideas: "+themes : ""}. Please confirm availability.`);
  useEffect(() => {
    const abort = new AbortController();
    const query = date ? "?" + new URLSearchParams({date}) : "";
    setLoading(true);
    setSlots([]);
    setAvailabilityError("");
    fetch("/api/session-availability"+query,{signal:abort.signal}).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (!abort.signal.aborted) { setSiteKey(data.siteKey); setSlots(data.slots); }
    }).catch(() => {
      if (!abort.signal.aborted) setAvailabilityError("Couldn’t load available times. Ask us on WhatsApp.");
    }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  },[date]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !slot || !token) return;
    const fields = new FormData(event.currentTarget);
    setSubmitting(true);
    setSubmitError("");
    try {
      const response = await fetch("/api/session-bookings",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({requestId:requestId.current,packageId:item.id,gown,shownTotal:total,date,slot,token,themes,
          name:fields.get("name"),phone:fields.get("phone"),payment:fields.get("payment")}),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      onReceipt({id:data.id,token:data.token});
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "The request could not be sent.");
      setToken("");
      setWidget((n) => n+1);
    } finally { setSubmitting(false); }
  }

  return (
    <form className="session-booking-grid" onSubmit={submit}>
      <p><strong>{formatPrice(total)}</strong>{gown ? " · Includes designer gown rental" : item.gownPrice ? " · Gown charges extra" : ""}</p>
      <label>Preferred date<input type="date" min={today} required value={date} onChange={(event) => {
        setSlot(""); setAvailabilityError(""); setDate(event.target.value);
      }} /></label>
      {loading && date && <p role="status">Checking studio times…</p>}
      {availabilityError && <p role="status">{availabilityError}</p>}
      {!loading && !availabilityError && date && (slots.length
        ? <label>Preferred time<select value={slot} onChange={(event) => setSlot(event.target.value)} required>
          <option value="">Choose a time</option>{slots.map((time) => <option key={time.id} value={time.id}>{time.label}</option>)}
        </select></label>
        : <p role="status">No times listed for this date. Try another date or ask the studio.</p>)}
      <label>Theme ideas <span>(optional)</span><input value={themes} maxLength={300} onChange={(event) => setThemes(event.target.value)}
        list={item.category === "baby" ? "baby-session-themes" : undefined} placeholder={item.category === "baby" ? "Princess, Little Krishna, Boss Baby…" : "Classic, floral, editorial…"} /></label>
      {item.category === "baby" && <datalist id="baby-session-themes"><option value="Princess" /><option value="Little Krishna" /><option value="Boss Baby" /></datalist>}
      <label>Your name<input name="name" autoComplete="name" required minLength={2} maxLength={120} /></label>
      <label>Mobile number<input name="phone" type="tel" autoComplete="tel" required maxLength={25} /></label>
      <label>Payment preference<select name="payment"><option value="studio">Pay at the studio</option><option value="upi">Direct UPI after studio confirmation</option></select></label>
      {siteKey && <TurnstileCheck key={widget} siteKey={siteKey} onToken={setToken} />}
      {submitError && <p role="alert">{submitError}</p>}
      <button className="ed-button" type="submit" disabled={loading || submitting || !!availabilityError || !slot || !token}>
        {submitting ? "Sending request…" : "Request this booking"}
      </button>
      <a className="ed-text-button" href={fallback} target="_blank" rel="noopener noreferrer">Ask on WhatsApp</a>
    </form>
  );
}

function BookingReceipt({ receipt }: { receipt: BookingLink }) {
  const [data, setData] = useState<BookingStatus | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [copied, setCopied] = useState(false);
  const query = new URLSearchParams(receipt);
  useEffect(() => {
    const abort = new AbortController();
    setData(null);
    setError("");
    fetch("/api/session-bookings?"+new URLSearchParams(receipt),{signal:abort.signal}).then(async (response) => {
      const status = await response.json();
      if (!response.ok) throw Error(status.error);
      if (!abort.signal.aborted) setData(status);
    }).catch((error) => { if (!abort.signal.aborted) setError(error.message); });
    return () => abort.abort();
  },[receipt,revision]);
  return (
    <div className="session-booking-grid">
      {error ? <p role="alert">{error}</p> : !data ? <p role="status">Checking booking status…</p> :
        data.status === "confirmed" ? <p role="status">Confirmed for {data.date}{data.time ? " · "+data.time.slice(0,5)+" IST" : ""}.</p> :
        data.status === "closed" ? <p role="status">This booking is closed.</p> :
        data.status === "completed" ? <p role="status">This session is complete.</p> :
        <p role="status">Request received. The studio will contact you to confirm your date and time.</p>}
      {data?.payment && <>
        <UpiQrCode {...data.payment} amountRupees={data.payment.amountPaise/100} orderRef={data.reference} />
        <a className="ed-text-button" href={whatsappLink(`Hi Rajmoti Studio, my session reference is ${data.reference}. My UPI transaction reference is: `)}
          target="_blank" rel="noopener noreferrer">Send the UPI reference for bank verification</a>
      </>}
      <button type="button" className="ed-button outline" onClick={() => setRevision((n) => n+1)}>Refresh status</button>
      <button type="button" className="ed-text-button" onClick={async () => {
        try { await navigator.clipboard.writeText(location.origin+"/packages?"+query); setCopied(true); }
        catch { setError("Copy this private link from your address bar."); }
      }}>{copied ? "Private link copied" : "Copy private booking link"}</button>
    </div>
  );
}
