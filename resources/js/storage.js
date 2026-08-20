/**
 * Storage / Gudang Management Module
 *
 * Semua data produk berasal dari window.StorageConfig.allProducts
 * yang di-inject oleh storage.blade.php via @json($products).
 * Tidak ada data dummy di file ini.
 */

(function () {
    const cfg = window.StorageConfig ?? null;

    // State
    const PER_PAGE = 10;
    let currentPage = 1;
    let filteredData = [];
    let activeProduct = null;

    // Helpers
    function formatRupiah(v) {
        return "Rp " + Number(v).toLocaleString("id-ID");
    }

    function getStatusBadge(isActive) {
        return isActive
            ? '<span class="px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs font-semibold">Aktif</span>'
            : '<span class="px-2 py-1 bg-gray-100 text-gray-500 rounded-full text-xs font-semibold">Nonaktif</span>';
    }

    function getImageSrc(product) {
        if (!cfg) return "";
        if (product.image_url) return product.image_url;
        if (product.image) return cfg.storageUrl + "/" + product.image;
        return cfg.defaultImg;
    }

    // Render Tabel
    function render() {
        const tableBody = document.getElementById("tableBody");
        const emptyState = document.getElementById("emptyState");
        const paginationInfo = document.getElementById("paginationInfo");
        const prevBtn = document.getElementById("prevBtn");
        const nextBtn = document.getElementById("nextBtn");

        if (!tableBody) return;

        const total = filteredData.length;
        const totalPages = Math.ceil(total / PER_PAGE) || 1;
        if (currentPage > totalPages) currentPage = totalPages;

        const start = (currentPage - 1) * PER_PAGE;
        const pageData = filteredData.slice(start, start + PER_PAGE);

        if (pageData.length === 0) {
            tableBody.innerHTML = "";
            if (emptyState) emptyState.style.display = "block";
        } else {
            if (emptyState) emptyState.style.display = "none";
            tableBody.innerHTML = pageData.map(buildRow).join("");
        }

        const showing =
            total === 0
                ? "0"
                : `${start + 1}-${Math.min(start + PER_PAGE, total)}`;
        if (paginationInfo)
            paginationInfo.textContent = `Menampilkan ${showing} dari ${total} produk`;
        if (prevBtn) prevBtn.disabled = currentPage <= 1;
        if (nextBtn)
            nextBtn.disabled = currentPage >= totalPages || total === 0;
    }

    /**
     * Bangun HTML satu baris tabel untuk satu produk.
     */
    function buildRow(p) {
        const categoryName = p.category?.name_categories ?? "-";
        const unitName = p.unit?.name_unit ?? "";
        const imgSrc = getImageSrc(p);
        const stockDisplay = unitName
            ? `${p.stock} <span class="text-gray-400 text-xs font-medium">${unitName}</span>`
            : p.stock;

        return `
            <tr class="hover:bg-gray-50 transition-colors" data-id="${p.id}">
                <td class="px-4 py-3">
                    <img src="${imgSrc}"
                         onerror="this.src='${cfg.defaultImg}'"
                         alt="${p.name_product}"
                         class="w-12 h-12 object-cover rounded-lg border border-gray-200" />
                </td>
                <td class="px-4 py-3 font-medium text-gray-900">${p.name_product}</td>
                <td class="px-4 py-3 text-gray-600">${categoryName}</td>
                <td class="px-4 py-3 text-right text-gray-700">${stockDisplay}</td>
                <td class="px-4 py-3 text-right text-gray-700">${formatRupiah(p.price)}</td>
                <td class="px-4 py-3">${getStatusBadge(p.is_active)}</td>
                <td class="px-4 py-3 text-center">
                    <button class="action-btn p-1 rounded-full hover:bg-gray-100 transition-colors"
                            data-id="${p.id}" title="Aksi">
                        <span class="material-symbols-outlined text-gray-500" style="font-size:20px">more_vert</span>
                    </button>
                </td>
            </tr>
        `;
    }

    // Search

    /**
     * Filter produk berdasarkan input pencarian (nama, kategori, atau satuan).
     * Dipanggil setiap kali pengguna mengetik di kolom search.
     */
    function setupSearch(allProducts) {
        const searchInput = document.getElementById("searchInput");
        if (!searchInput) return;

        searchInput.addEventListener("input", () => {
            const q = searchInput.value.toLowerCase().trim();
            filteredData = q
                ? allProducts.filter(
                      (p) =>
                          p.name_product.toLowerCase().includes(q) ||
                          (p.category?.name_categories ?? "")
                              .toLowerCase()
                              .includes(q) ||
                          (p.unit?.name_unit ?? "").toLowerCase().includes(q),
                  )
                : [...allProducts];
            currentPage = 1;
            render();
        });
    }

    // Pagination
    function setupPagination() {
        const prevBtn = document.getElementById("prevBtn");
        const nextBtn = document.getElementById("nextBtn");

        if (prevBtn)
            prevBtn.addEventListener("click", () => {
                currentPage--;
                render();
            });
        if (nextBtn)
            nextBtn.addEventListener("click", () => {
                currentPage++;
                render();
            });
    }

    // Action Menu

    /**
     * Posisikan dan tampilkan dropdown action menu di dekat tombol yang diklik.
     */
    function positionAndShowMenu(btn) {
        const actionMenu = document.getElementById("actionMenu");
        if (!actionMenu) return;

        actionMenu.style.visibility = "hidden";
        actionMenu.classList.remove("hidden");

        const rect = btn.getBoundingClientRect();
        const menuH = actionMenu.offsetHeight;
        const menuW = actionMenu.offsetWidth;
        const spaceBelow = window.innerHeight - rect.bottom;

        const top =
            spaceBelow < menuH + 8 ? rect.top - menuH - 4 : rect.bottom + 4;
        const left = Math.max(
            8,
            Math.min(rect.right - menuW, window.innerWidth - menuW - 8),
        );

        actionMenu.style.top = top + "px";
        actionMenu.style.left = left + "px";
        actionMenu.style.visibility = "visible";
    }

    function setupActionMenu(allProducts) {
        const actionMenu = document.getElementById("actionMenu");
        const menuEdit = document.getElementById("menuEdit");
        const menuToggle = document.getElementById("menuToggle");
        const menuDelete = document.getElementById("menuDelete");
        const toggleIcon = document.getElementById("menuToggleIcon");
        const toggleLabel = document.getElementById("menuToggleLabel");

        document.addEventListener("click", (e) => {
            const btn = e.target.closest(".action-btn");

            if (btn) {
                e.stopPropagation();
                const id = parseInt(btn.dataset.id);
                activeProduct = allProducts.find((p) => p.id === id) ?? null;

                if (activeProduct) {
                    if (toggleIcon)
                        toggleIcon.textContent = activeProduct.is_active
                            ? "toggle_off"
                            : "toggle_on";
                    if (toggleLabel)
                        toggleLabel.textContent = activeProduct.is_active
                            ? "Nonaktifkan"
                            : "Aktifkan";
                }

                positionAndShowMenu(btn);
                return;
            }

            if (actionMenu) actionMenu.classList.add("hidden");
        });

        if (menuEdit) {
            menuEdit.addEventListener("click", () => {
                if (!activeProduct) return;
                window.location.href = `${cfg.editBaseUrl}/${activeProduct.id}/edit`;
            });
        }

        // Submit form toggle aktif/nonaktif
        if (menuToggle) {
            menuToggle.addEventListener("click", () => {
                if (!activeProduct) return;
                if (actionMenu) actionMenu.classList.add("hidden");
                const form = document.getElementById("toggleForm");
                form.action = `${cfg.toggleBase}/${activeProduct.id}/toggle`;
                form.submit();
            });
        }

        // Tampilkan modal konfirmasi sebelum menghapus produk
        if (menuDelete) {
            menuDelete.addEventListener("click", () => {
                if (!activeProduct) return;
                if (actionMenu) actionMenu.classList.add("hidden");
                showDeleteModal(activeProduct);
            });
        }
    }

    // Modal Konfirmasi Hapus

    /**
     * Inject elemen modal konfirmasi hapus ke dalam DOM.
     */
    function injectDeleteModal() {
        if (document.getElementById("deleteConfirmModal")) return;

        const modal = document.createElement("div");
        modal.id = "deleteConfirmModal";
        modal.className =
            "fixed inset-0 z-[100] flex items-center justify-center";
        modal.style.display = "none";
        modal.innerHTML = `
            <div id="deleteModalBackdrop"
                 class="absolute inset-0 bg-black/30 backdrop-blur-sm transition-opacity duration-200"></div>

            <div class="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 p-8 flex flex-col items-center text-center
                        transform transition-all duration-200 scale-95 opacity-0"
                 id="deleteModalCard">

                <div class="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mb-5">
                    <span class="material-symbols-outlined text-red-600" style="font-size:32px">delete_forever</span>
                </div>

                <h2 class="text-xl font-bold text-gray-900 mb-2">Hapus Produk</h2>
                <p class="text-sm text-gray-500 mb-4">
                    Produk <span id="deleteProductName" class="font-semibold text-gray-800"></span>
                    akan dihapus secara permanen.
                </p>

                <div class="flex gap-3 w-full">
                    <button id="deleteCancelBtn"
                        class="flex-1 px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold text-red-600
                               hover:bg-gray-50 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-300">
                        Batal
                    </button>
                    <button id="deleteConfirmBtn"
                        class="flex-1 px-4 py-2.5 rounded-xl bg-teal-800 text-sm font-semibold text-white
                               hover:bg-teal-900 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500">
                        Hapus
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        document
            .getElementById("deleteCancelBtn")
            .addEventListener("click", hideDeleteModal);
        document
            .getElementById("deleteModalBackdrop")
            .addEventListener("click", hideDeleteModal);

        // Submit form hapus setelah pengguna mengkonfirmasi
        document
            .getElementById("deleteConfirmBtn")
            .addEventListener("click", () => {
                if (!activeProduct) return;
                hideDeleteModal();
                const form = document.getElementById("deleteForm");
                form.action = `${cfg.deleteBase}/${activeProduct.id}`;
                form.submit();
            });
    }

    /**
     * Tampilkan modal konfirmasi hapus dengan animasi masuk.
     */
    function showDeleteModal(product) {
        const modal = document.getElementById("deleteConfirmModal");
        const card = document.getElementById("deleteModalCard");
        const nameEl = document.getElementById("deleteProductName");

        if (!modal || !card || !nameEl) return;

        nameEl.textContent = `"${product.name_product}"`;
        modal.style.display = "flex";

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                card.classList.remove("scale-95", "opacity-0");
                card.classList.add("scale-100", "opacity-100");
            });
        });
    }

    /**
     * Sembunyikan modal konfirmasi hapus dengan animasi keluar.
     */
    function hideDeleteModal() {
        const modal = document.getElementById("deleteConfirmModal");
        const card = document.getElementById("deleteModalCard");
        if (!modal || !card) return;

        card.classList.remove("scale-100", "opacity-100");
        card.classList.add("scale-95", "opacity-0");

        setTimeout(() => {
            modal.style.display = "none";
        }, 200);
    }

    // Init

    /**
     * Entry point: inisialisasi halaman gudang.
     * Membaca data produk dari window.StorageConfig yang di-inject Blade,
     * lalu memasang semua handler dan merender tabel pertama kali.
     */
    function init() {
        if (!cfg || !cfg.allProducts) return;

        const allProducts = cfg.allProducts;
        filteredData = [...allProducts];

        injectDeleteModal();
        setupSearch(allProducts);
        setupPagination();
        setupActionMenu(allProducts);
        render();
    }

    document.addEventListener("DOMContentLoaded", init);
})();
