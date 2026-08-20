document.addEventListener("DOMContentLoaded", () => {
    if (document.getElementById("btn-predict")) {
        document
            .getElementById("btn-predict")
            .addEventListener("click", handlePrediction);
    }

    const tableBody = document.getElementById("history-table-body");
    if (tableBody) {
        tableBody.addEventListener("click", (e) => {
            const btn = e.target.closest(".btn-restock");
            if (btn) handleRestockClick(btn);
        });
    }
});

async function handlePrediction() {
    const productSelect = document.getElementById("product-select");
    const leadTimeInput = document.getElementById("lead-time");

    const productId = productSelect.value;
    const leadTime  = leadTimeInput.value;

    if (!productId) {
        showError("Silakan pilih produk terlebih dahulu.");
        return;
    }
    if (!leadTime || leadTime < 1) {
        showError("Lead time harus diisi minimal 1 hari.");
        return;
    }

    showLoading();

    try {
        const response = await fetch(PREDICT_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRF-TOKEN": CSRF_TOKEN,
                Accept: "application/json",
            },
            body: JSON.stringify({
                product_id: productId,
                lead_time: parseInt(leadTime),
            }),
        });

        const json = await response.json();

        if (!response.ok || !json.success) {
            showError(json.message || "Terjadi kesalahan saat prediksi.");
            return;
        }

        showResult(json.data);
        updateHistoryRow(json.data);
    } catch (error) {
        showError("Gagal terhubung ke server: " + error.message);
    }
}

/* ------------------------------------------------------------------ */
/*  Restock: mulai proses restock saat tombol diklik                  */
/* ------------------------------------------------------------------ */
async function handleRestockClick(btn) {
    const productId = btn.dataset.productId;

    btn.disabled = true;
    btn.innerHTML =
        `<span class="w-2 h-2 rounded-full bg-white animate-pulse inline-block"></span>Memulai...`;

    try {
        const response = await fetch(RESTOCK_START_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRF-TOKEN": CSRF_TOKEN,
                Accept: "application/json",
            },
            body: JSON.stringify({ product_id: productId }),
        });

        const json = await response.json();

        if (!response.ok || !json.success) {
            alert(json.message || "Gagal memulai restock.");
            resetRestockButton(btn);
            return;
        }

        // Ganti tombol jadi status "Proses"
        btn.outerHTML =
            `<button type="button" disabled ` +
            `class="history-action inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-100 text-blue-700 cursor-not-allowed">` +
            `<span class="w-2 h-2 rounded-full bg-blue-500 animate-pulse inline-block"></span>Proses</button>`;
    } catch (error) {
        alert("Gagal terhubung ke server: " + error.message);
        resetRestockButton(btn);
    }
}

function resetRestockButton(btn) {
    btn.disabled = false;
    btn.innerHTML =
        `<span class="material-symbols-outlined text-sm">local_shipping</span>Restock`;
}

/* ------------------------------------------------------------------ */
/*  Update baris tabel riwayat secara langsung setelah prediksi sukses */
/* ------------------------------------------------------------------ */
function updateHistoryRow(data) {
    const row = document.getElementById("history-row-" + data.product_id);
    if (!row) return;

    const currentStock = data.current_stock ?? 0;
    const rop          = data.rop;
    const safetyStock  = data.rekomendasi_stok;
    const isAman       = currentStock >= rop;
    const leadTime     = data.lead_time ?? 7;

    // Safety Stock
    const ssEl = row.querySelector(".history-safety-stock");
    if (ssEl) ssEl.textContent = safetyStock;

    // Stok ROP
    const ropEl = row.querySelector(".history-rop");
    if (ropEl) ropEl.textContent = rop;

    // Tanggal Prediksi
    const tglEl = row.querySelector(".history-tanggal");
    if (tglEl) tglEl.textContent = data.tanggal;

    // MAPE
    const mapeEl = row.querySelector(".history-mape");
    if (mapeEl) {
        if (data.mape !== null && data.mape !== undefined) {
            mapeEl.outerHTML = renderMapeBadge(data.mape, "history-mape");
        } else {
            mapeEl.outerHTML = `<span class="history-mape text-xs text-on-surface-variant">—</span>`;
        }
    }

    // Jumlah Harus Distock
    const jumlahEl = row.querySelector(".history-jumlah-restock");
    if (jumlahEl) {
        const jumlah = Math.max(0, safetyStock - currentStock);
        if (jumlah > 0) {
            jumlahEl.outerHTML =
                `<span class="history-jumlah-restock font-bold text-amber-700">${jumlah}</span>` +
                `<span class="text-xs text-on-surface-variant ml-1">unit</span>`;
        } else {
            jumlahEl.outerHTML = `<span class="history-jumlah-restock text-outline-variant font-medium">-</span>`;
        }
    }

    // Tanggal Restock Selesai (reset karena prediksi baru)
    const tglSelesaiEl = row.querySelector(".history-tanggal-selesai");
    if (tglSelesaiEl) {
        tglSelesaiEl.outerHTML = `<span class="history-tanggal-selesai text-outline-variant font-medium">-</span>`;
    }

    // Status
    const statusEl = row.querySelector(".history-status");
    if (statusEl) {
        if (isAman) {
            statusEl.outerHTML =
                `<span class="history-status inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700">` +
                `<span class="w-1.5 h-1.5 rounded-full bg-green-500 inline-block"></span>Aman</span>`;
        } else {
            statusEl.outerHTML =
                `<span class="history-status inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">` +
                `<span class="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block"></span>Perlu Restock</span>`;
        }
    }

    // Action (reset ke tombol Restock kalau perlu, atau '-')
    const actionEl = row.querySelector(".history-action");
    if (actionEl) {
        if (!isAman) {
            actionEl.outerHTML =
                `<button type="button" data-product-id="${data.product_id}" data-lead-time="${leadTime}" ` +
                `class="history-action btn-restock inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-white hover:bg-amber-600 active:scale-95 transition-all">` +
                `<span class="material-symbols-outlined text-sm">local_shipping</span>Restock</button>`;
        } else {
            actionEl.outerHTML = `<span class="history-action text-outline-variant font-medium">-</span>`;
        }
    }

    row.classList.add("bg-primary/5");
    setTimeout(() => row.classList.remove("bg-primary/5"), 2000);
}

/* ------------------------------------------------------------------ */
/*  Helper: label & warna MAPE sesuai interpretasi notebook            */
/* ------------------------------------------------------------------ */
function getMapeInfo(mape) {
    if (mape < 10)  return { label: "Akurasi Sangat Baik" };
    if (mape < 20)  return { label: "Akurasi Baik" };
    if (mape < 50)  return { label: "Akurasi Cukup" };
    return              { label: "Akurasi Rendah" };
}

/* ------------------------------------------------------------------ */
/*  Helper: render badge MAPE (dipakai di tabel riwayat jika perlu)    */
/* ------------------------------------------------------------------ */
function renderMapeBadge(mape, extraClass = "") {
    let colorClass, label;

    if (mape < 10) {
        colorClass = "bg-green-100 text-green-700";
        label      = "Sangat Baik";
    } else if (mape < 20) {
        colorClass = "bg-blue-100 text-blue-700";
        label      = "Baik";
    } else if (mape < 50) {
        colorClass = "bg-amber-100 text-amber-700";
        label      = "Cukup";
    } else {
        colorClass = "bg-red-100 text-red-700";
        label      = "Rendah";
    }

    return (
        `<span class="${extraClass} inline-flex flex-col items-center px-2 py-0.5 rounded-lg ${colorClass} text-xs font-semibold leading-tight">` +
        `<span>${mape.toFixed(2)}%</span>` +
        `<span class="font-normal opacity-75">${label}</span>` +
        `</span>`
    );
}

function showLoading() {
    setState("loading");
    document.getElementById("btn-predict").disabled  = true;
    document.getElementById("product-select").disabled = true;
    document.getElementById("lead-time").disabled      = true;
    document.getElementById("btn-text").textContent   = "Menghitung...";
}

function showResult(data) {
    document.getElementById("result-product-name").textContent = data.product_name;
    document.getElementById("result-qty").textContent          = data.rekomendasi_stok;
    document.getElementById("result-rop").textContent          = data.rop;
    document.getElementById("result-date").textContent         = "Diprediksi: " + data.tanggal;

    // MAPE
    const mapeContainer = document.getElementById("result-mape-container");
    if (mapeContainer) {
        if (data.mape !== null && data.mape !== undefined) {
            const { label } = getMapeInfo(data.mape);
            document.getElementById("result-mape-value").textContent = data.mape.toFixed(2) + "%";
            document.getElementById("result-mape-label").textContent = label;
            mapeContainer.classList.remove("hidden");
        } else {
            mapeContainer.classList.add("hidden");
        }
    }

    const currentStock = data.current_stock ?? 0;
    const rop          = data.rop;
    const isSafe       = currentStock >= rop;

    const safeEl   = document.getElementById("result-stock-safe");
    const dangerEl = document.getElementById("result-stock-danger");

    if (isSafe) {
        document.getElementById("result-current-stock-safe").textContent = currentStock;
        safeEl.classList.remove("hidden");
        dangerEl.classList.add("hidden");
    } else {
        document.getElementById("result-current-stock-danger").textContent = currentStock;
        dangerEl.classList.remove("hidden");
        safeEl.classList.add("hidden");
    }

    setState("data");
    resetButton();

    document
        .getElementById("result-data")
        .scrollIntoView({ behavior: "smooth", block: "start" });
}

function showError(message) {
    document.getElementById("result-error-msg").textContent = message;
    setState("error");
    resetButton();
}

function setState(state) {
    const states = ["empty", "loading", "data", "error"];
    states.forEach((s) => {
        const el = document.getElementById("result-" + s);
        if (el) el.classList.toggle("hidden", s !== state);
    });
}

function resetButton() {
    document.getElementById("btn-predict").disabled    = false;
    document.getElementById("product-select").disabled = false;
    document.getElementById("lead-time").disabled      = false;
    document.getElementById("btn-text").textContent    = "Hitung Prediksi";
}