import { invoke } from "@tauri-apps/api/core";

// Halaman diagnostik startup NexoraTalk: menjalankan langkah startup satu per
// satu dengan status terlihat di layar. Bila aplikasi mati di tengah, langkah
// terakhir yang terlihat + berkas startup.log menunjukkan penyebabnya.

const app = document.getElementById("app")!;
app.innerHTML = `
  <div style="padding:28px 20px;font-family:sans-serif;color:#0f172a;max-width:520px;margin:0 auto">
    <div style="font-size:40px;text-align:center">💬</div>
    <div style="font-weight:800;font-size:19px;text-align:center;margin-top:6px">NexoraTalk — Mode Diagnostik</div>
    <div style="color:#7a7264;font-size:13px;text-align:center;margin:6px 0 18px">
      Memeriksa startup langkah demi langkah. Kalau aplikasi tertutup di tengah,
      ingat langkah terakhir yang terlihat lalu kabari Hana.
    </div>
    <div id="steps"></div>
    <div id="done" style="display:none;text-align:center;margin-top:20px">
      <div style="font-weight:700;margin-bottom:12px">Semua langkah lolos ✅</div>
      <button id="open" style="padding:12px 26px;border-radius:12px;border:0;background:#2f6fde;color:#fff;font-weight:700;font-size:15px">Buka NexoraTalk</button>
    </div>
  </div>`;

const stepsEl = document.getElementById("steps")!;
function stepRow(n: number, label: string): HTMLElement {
  const div = document.createElement("div");
  div.style.cssText = "background:#fff;border:1px solid #e5ddcb;border-radius:12px;padding:12px 14px;margin-bottom:10px;font-size:14px";
  div.innerHTML = `<b>Langkah ${n}:</b> ${label} <span class="st" style="float:right">⏳</span><div class="msg" style="color:#7a7264;font-size:12.5px;margin-top:4px"></div>`;
  stepsEl.appendChild(div);
  return div;
}
function setStep(div: HTMLElement, ok: boolean, msg: string) {
  div.querySelector(".st")!.textContent = ok ? "✅" : "❌";
  div.querySelector(".msg")!.textContent = msg;
}
async function dlog(msg: string) {
  try { await invoke("diag_log", { message: msg }); } catch { /* log opsional */ }
}

async function run() {
  const s1 = stepRow(1, "Halaman tampil (WebView + JavaScript jalan)");
  setStep(s1, true, "Halaman diagnostik berhasil dimuat.");
  await dlog("diag langkah 1 ok: halaman tampil");

  const s2 = stepRow(2, "Mengambil data akun (get_manager_state)");
  let snap: any = null;
  try {
    snap = await invoke("get_manager_state");
    const accounts = snap?.accounts?.length ?? "?";
    const groups = snap?.groupChats?.length ?? "?";
    setStep(s2, true, `Data terbaca. Akun: ${accounts}, grup: ${groups}.`);
    await dlog(`diag langkah 2 ok: akun=${accounts} grup=${groups}`);
  } catch (e) {
    setStep(s2, false, `Gagal: ${String(e)}`);
    await dlog(`diag langkah 2 GAGAL: ${String(e)}`);
  }

  const s3 = stepRow(3, "Membuat grup bawaan (seeding)");
  try {
    const groups = snap?.groupChats ?? [];
    if (Array.isArray(groups) && groups.length === 0) {
      await invoke("create_group_chat", { name: "NexoraTalk", members: [] });
      setStep(s3, true, "Grup NexoraTalk berhasil dibuat.");
      await dlog("diag langkah 3 ok: grup dibuat");
    } else {
      setStep(s3, true, "Grup sudah ada, seeding dilewati.");
      await dlog("diag langkah 3 ok: grup sudah ada");
    }
  } catch (e) {
    setStep(s3, false, `Gagal: ${String(e)}`);
    await dlog(`diag langkah 3 GAGAL: ${String(e)}`);
  }

  const s4 = stepRow(4, "Memeriksa sidik jari (plugin biometric)");
  try {
    const ok = await invoke<boolean>("biometric_available");
    setStep(s4, true, ok ? "Sidik jari tersedia di HP ini." : "Sidik jari tidak tersedia (tidak apa-apa).");
    await dlog(`diag langkah 4 ok: biometric=${ok}`);
  } catch (e) {
    setStep(s4, false, `Gagal: ${String(e)}`);
    await dlog(`diag langkah 4 GAGAL: ${String(e)}`);
  }

  const s5 = stepRow(5, "Sinkron kuota (trigger_quota_sync)");
  try {
    await invoke("trigger_quota_sync");
    setStep(s5, true, "Sinkron kuota berjalan.");
    await dlog("diag langkah 5 ok");
  } catch (e) {
    setStep(s5, false, `Gagal: ${String(e)}`);
    await dlog(`diag langkah 5 GAGAL: ${String(e)}`);
  }

  await dlog("diag selesai: semua langkah dijalankan");
  document.getElementById("done")!.style.display = "block";
  document.getElementById("open")!.addEventListener("click", async () => {
    await dlog("diag: membuka UI penuh");
    await import("./main.ts");
  });
}

void run();
