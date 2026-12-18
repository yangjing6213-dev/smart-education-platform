"use client";

// The image is fetched only on request. Do not retain a decoded picture after closing.
const cleaners = new WeakMap<HTMLDialogElement, () => void>();
function watchDialog(element: HTMLDialogElement | null) {
  if (!element) return;
  return () => cleaners.get(element)?.();
}

export function CarePhoto({record, scope, onViewed}: {
  onViewed?: () => void;
  record: {id:string;version:number;hasPhoto?:boolean};
  scope: "staff"|"parent"|"admin";
}) {
  if (!record.hasPhoto) return null;
  const base = scope === "admin" ? "/api/admin/staff" : "/api-local/" + scope;
  async function show(button: HTMLButtonElement) {
    const dialog = button.nextElementSibling as HTMLDialogElement;
    const img = dialog.querySelector("img")!;
    const status = dialog.querySelector("p")!;
    const controller = new AbortController();
    function hide() { if (document.hidden) dialog.close(); }
    const clean = () => {
      controller.abort();
      document.removeEventListener("visibilitychange",hide);
      img.removeAttribute("src");
      img.hidden = true;
      cleaners.delete(dialog);
      dialog.removeEventListener("close", clean);
    };
    cleaners.set(dialog,clean);
    dialog.addEventListener("close",clean);
    document.addEventListener("visibilitychange",hide);
    dialog.showModal();
    status.textContent = "正在读取照片…";
    const timeout = window.setTimeout(()=>controller.abort(),10000);
    try {
      const response = await fetch(base + "/care-records/" + record.id + "/photo", {
        cache:"no-store",credentials:"same-origin",redirect:"error",signal:controller.signal,
      });
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      const raw = data?.photo_base64;
      if (data?.version !== record.version || typeof raw !== "string" || raw.length > 61440 ||
        !/^\/9j\/[A-Za-z0-9+/]+=*$/u.test(raw)) throw new Error();
      if (!dialog.open || controller.signal.aborted) return;
      img.src = "data:image/jpeg;base64," + raw;
      await img.decode();
      if (dialog.isConnected && dialog.open && !controller.signal.aborted) { status.textContent = ""; img.hidden = false; onViewed?.(); }
    } catch {
      if (dialog.open) status.textContent = "照片暂不可用，请刷新记录后重试。";
    } finally {
      window.clearTimeout(timeout);
    }
  }
  return <div key={record.version} style={{marginBlock:12}}>
    <button type="button" className="workspace-button" aria-haspopup="dialog"
      onClick={e=>void show(e.currentTarget)}>查看照片</button>
    <dialog ref={watchDialog} aria-label="成长照片" style={{border:0,borderRadius:16,maxWidth:"92vw",maxHeight:"90vh"}}>
      <button type="button" className="workspace-button" onClick={e=>e.currentTarget.closest("dialog")?.close()}>关闭照片</button>
      <p role="status" />

      <img alt="成长记录照片" hidden style={{maxWidth:"100%",maxHeight:"70vh",borderRadius:12}}/>
    </dialog>
  </div>;
}
