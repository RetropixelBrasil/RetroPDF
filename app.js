/* RetroPDF™ — app.js */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const pageType = document.body.dataset.page;
  const RECENT_KEY = "retropdf_recent";
  let pdfDocument = null;
  let currentPdfUrl = null;
  let currentPdfName = "";
  let currentPage = 1;
  let zoom = 1;
  let selectionRange = null;
  let lastActivePage = null;

  const readAsDataURL = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error("Não foi possível ler o arquivo."));
    reader.readAsDataURL(file);
  });

  function updateYear() {
    const year = new Date().getFullYear();
    document.querySelectorAll("[data-current-year]").forEach(el => {
      el.textContent = year <= 2025 ? "2025-2026" : `2025-${year}`;
    });
  }

  function getRecent() {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); }
    catch { return []; }
  }

  async function rememberFile(file, dataUrl) {
    const items = getRecent().filter(item => item.name !== file.name);
    items.unshift({ name: file.name, date: new Date().toLocaleString("pt-BR") });
    localStorage.setItem(RECENT_KEY, JSON.stringify(items.slice(0, 12)));
    // O conteúdo fica disponível somente durante a sessão atual do navegador.
    // Assim, clicar em um recente reabre o arquivo sem pedir nova seleção.
    try { sessionStorage.setItem(`retropdf_recent_data:${file.name}`, dataUrl); }
    catch (error) { console.warn("Não foi possível guardar uma cópia temporária do PDF:", error); }
    renderRecent();
  }

  function renderRecent() {
    const list = $("recentList");
    if (!list) return;
    list.replaceChildren();
    const header = document.createElement("div");
    header.className = "recent-header";
    ["Nome do arquivo", "Última abertura"].forEach(value => {
      const span = document.createElement("span");
      span.textContent = value;
      header.append(span);
    });
    list.append(header);

    const items = getRecent();
    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      const img = document.createElement("img");
      img.src = "assets/folder-open.png";
      img.alt = "";
      const strong = document.createElement("strong");
      strong.textContent = "Nenhum documento recente.";
      const note = document.createElement("span");
      note.textContent = "Seus documentos abertos aparecerão aqui.";
      empty.append(img, strong, note);
      list.append(empty);
      return;
    }

    items.forEach(file => {
      const row = document.createElement("div");
      row.className = "recent-item";
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.setAttribute("aria-label", `Abrir ${file.name}`);
      const name = document.createElement("span");
      name.className = "recent-name";
      const icon = document.createElement("img");
      icon.src = "assets/document-text.png";
      icon.alt = "";
      const label = document.createElement("span");
      label.textContent = file.name;
      name.append(icon, label);
      const date = document.createElement("span");
      date.textContent = file.date;
      row.append(name, date);
      const activate = () => openRecent(file.name);
      row.addEventListener("click", activate);
      row.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activate();
        }
      });
      list.append(row);
    });
  }

  function openRecent(name) {
    let dataUrl = null;
    try { dataUrl = sessionStorage.getItem(`retropdf_recent_data:${name}`); }
    catch {}
    if (dataUrl) {
      sessionStorage.setItem("retropdf_current_data", dataUrl);
      sessionStorage.setItem("retropdf_current_name", name);
      location.href = "leitor.html";
      return;
    }
    // Após encerrar a sessão, por segurança o navegador exige que o arquivo seja selecionado novamente.
    const input = $("pdfFileInput");
    if (!input) return;
    input.dataset.expectedName = name;
    input.click();
  }

  function openPicker() {
    const input = $("pdfFileInput");
    if (!input) return;
    delete input.dataset.expectedName;
    input.click();
  }

  async function handleSelectedFile(file) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      alert("Selecione um arquivo PDF válido.");
      return;
    }
    const input = $("pdfFileInput");
    const expected = input?.dataset.expectedName;
    if (input) delete input.dataset.expectedName;
    if (expected && expected !== file.name) {
      alert(`O arquivo selecionado não é "${expected}". Escolha o documento correto.`);
      return;
    }
    try {
      const dataUrl = await readAsDataURL(file);
      await rememberFile(file, dataUrl);
      sessionStorage.setItem("retropdf_current_data", dataUrl);
      sessionStorage.setItem("retropdf_current_name", file.name);
      if (pageType === "reader") {
        await loadPdf(dataUrl, file.name);
      } else {
        location.href = "leitor.html";
      }
    } catch (error) {
      console.error(error);
      alert("Não foi possível preparar este PDF. O arquivo pode ser grande demais para o armazenamento temporário do navegador.");
    }
  }

  function closeMenus() {
    document.querySelectorAll(".menu.open").forEach(menu => {
      menu.classList.remove("open");
      menu.querySelector(".menu-trigger")?.setAttribute("aria-expanded", "false");
    });
  }

  function setupMenus() {
    document.querySelectorAll(".menu-trigger").forEach(trigger => {
      trigger.addEventListener("click", event => {
        event.stopPropagation();
        const menu = trigger.closest(".menu");
        const opening = !menu.classList.contains("open");
        closeMenus();
        if (opening) {
          menu.classList.add("open");
          trigger.setAttribute("aria-expanded", "true");
        }
      });
    });
    document.addEventListener("click", closeMenus);
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        closeMenus();
        document.querySelectorAll(".mobile-menu-panel").forEach(panel => { panel.hidden = true; });
        $("readerMoreButton")?.setAttribute("aria-expanded", "false");
        $("creatorMoreButton")?.setAttribute("aria-expanded", "false");
      }
    });
  }

  function setupMobileMenu(buttonId, panelId) {
    const button = $(buttonId);
    const panel = $(panelId);
    if (!button || !panel) return;
    button.addEventListener("click", event => {
      event.stopPropagation();
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
    });
    document.addEventListener("click", event => {
      if (!panel.contains(event.target) && !button.contains(event.target)) {
        panel.hidden = true;
        button.setAttribute("aria-expanded", "false");
      }
    });
  }

  function setStatus(text) {
    if ($("readerStatus")) $("readerStatus").textContent = text;
  }

  async function loadPdf(data, name) {
    if (!window.pdfjsLib) {
      setStatus("PDF.js indisponível");
      alert("Não foi possível carregar PDF.js. Verifique sua conexão.");
      return;
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    currentPdfUrl = data;
    currentPdfName = name || "Documento PDF";
    setStatus("Abrindo PDF…");
    try {
      pdfDocument = await pdfjsLib.getDocument(data).promise;
      currentPage = 1;
      $("readerEmpty").hidden = true;
      $("readerFileName").textContent = currentPdfName;
      $("documentTab").textContent = currentPdfName;
      $("pageCount").textContent = pdfDocument.numPages;
      await renderPages();
      await renderThumbnails();
      setStatus("Documento aberto");
    } catch (error) {
      console.error(error);
      setStatus("Falha ao abrir PDF");
      $("readerEmpty").hidden = false;
      $("readerEmpty").querySelector("p").textContent = "Não foi possível abrir este PDF. Selecione o arquivo novamente.";
    }
  }

  async function renderPages() {
    if (!pdfDocument) return;
    const container = $("pdfPages");
    container.replaceChildren();
    setStatus("Carregando…");
    for (let n = 1; n <= pdfDocument.numPages; n++) {
      const pdfPage = await pdfDocument.getPage(n);
      const viewport = pdfPage.getViewport({ scale: zoom });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const wrapper = document.createElement("div");
      wrapper.className = "pdf-page";
      wrapper.dataset.page = n;
      wrapper.append(canvas);
      container.append(wrapper);
      await pdfPage.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    }
    $("zoomLabel").textContent = `${Math.round(zoom * 100)}%`;
    $("pageCount").textContent = pdfDocument.numPages;
    goToPage(currentPage);
    setStatus("Documento aberto");
  }

  async function renderThumbnails() {
    const list = $("thumbnailList");
    if (!list || !pdfDocument) return;
    list.replaceChildren();
    for (let n = 1; n <= pdfDocument.numPages; n++) {
      const pdfPage = await pdfDocument.getPage(n);
      const viewport = pdfPage.getViewport({ scale: .18 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await pdfPage.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "thumbnail-item" + (n === 1 ? " active" : "");
      button.append(canvas);
      const label = document.createElement("span");
      label.textContent = `Página ${n}`;
      button.append(label);
      button.addEventListener("click", () => goToPage(n));
      list.append(button);
    }
  }

  function goToPage(n) {
    if (!pdfDocument) return;
    currentPage = Math.max(1, Math.min(pdfDocument.numPages, Number(n) || 1));
    $("pageNumber").value = currentPage;
    document.querySelectorAll(".thumbnail-item").forEach((item, index) => item.classList.toggle("active", index + 1 === currentPage));
    document.querySelector(`.pdf-page[data-page="${currentPage}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function zoomBy(amount) {
    if (!pdfDocument) return;
    zoom = Math.max(.4, Math.min(3, zoom + amount));
    renderPages();
  }

  function downloadPdf() {
    if (!currentPdfUrl) { alert("Abra um PDF primeiro."); return; }
    const link = document.createElement("a");
    link.href = currentPdfUrl;
    link.download = currentPdfName || "documento.pdf";
    document.body.append(link);
    link.click();
    link.remove();
  }

  function printPdf() {
    if (!currentPdfUrl) { alert("Abra um PDF primeiro."); return; }
    const frame = document.createElement("iframe");
    frame.className = "print-frame";
    frame.src = currentPdfUrl;
    frame.onload = () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); }
      catch (error) { console.error(error); alert("Não foi possível iniciar a impressão neste navegador."); }
      setTimeout(() => frame.remove(), 60000);
    };
    document.body.append(frame);
  }

  function toggleThumbnails() { $("readerSidebar")?.classList.toggle("collapsed"); }

  function openAbout() {
    const dialog = $("aboutDialog");
    if (!dialog) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }
  function closeAbout() {
    const dialog = $("aboutDialog");
    if (dialog?.open) dialog.close();
    else dialog?.removeAttribute("open");
  }
  function setupAbout() {
    document.querySelectorAll("[data-open-about]").forEach(link => link.addEventListener("click", event => {
      event.preventDefault();
      closeMenus();
      openAbout();
    }));
    document.querySelectorAll("[data-close-about]").forEach(button => button.addEventListener("click", closeAbout));
    $("aboutDialog")?.addEventListener("click", event => { if (event.target === $("aboutDialog")) closeAbout(); });
  }

  function editor() { return $("documentEditor"); }
  function pages() { return editor() ? [...editor().querySelectorAll(".document-page")] : []; }

  function rememberSelection() {
    const selection = window.getSelection();
    if (selection && selection.rangeCount) {
      const range = selection.getRangeAt(0);
      if (editor()?.contains(range.commonAncestorContainer)) selectionRange = range.cloneRange();
    }
  }

  function restoreSelection() {
    if (!selectionRange || !editor()?.contains(selectionRange.commonAncestorContainer)) return;
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(selectionRange);
  }

  function execCommand(command, value = null) {
    const target = editor();
    if (!target) return;
    target.focus();
    restoreSelection();
    document.execCommand(command, false, value);
    rememberSelection();
    updatePageEstimate();
  }

  function newDocument() {
    if (!editor()) return;
    const hasText = pages().some(page => page.innerText.trim());
    if (hasText && !confirm("Criar um novo documento? O conteúdo atual será substituído.")) return;
    editor().replaceChildren(createPage(1));
    lastActivePage = editor().firstElementChild;
    $("documentTitle").value = "Meu documento";
    selectionRange = null;
    updatePageEstimate();
    editor().querySelector(".document-page")?.focus();
    $("editorArea")?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function createPage(number) {
    const sheet = document.createElement("section");
    sheet.className = "document-page";
    sheet.contentEditable = "true";
    sheet.spellcheck = true;
    sheet.setAttribute("aria-label", `Página ${number}`);
    sheet.dataset.page = number;
    return sheet;
  }

  function insertPage() {
    const container = editor();
    if (!container) return;
    const allPages = pages();
    const focused = document.activeElement?.closest?.(".document-page");
    const current = focused && container.contains(focused) ? focused : (lastActivePage && container.contains(lastActivePage) ? lastActivePage : allPages[allPages.length - 1]);
    const next = createPage(allPages.length + 1);
    if (current?.nextSibling) current.after(next);
    else container.append(next);
    renumberPages();
    next.focus();
    lastActivePage = next;
    const range = document.createRange();
    range.selectNodeContents(next);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    selectionRange = range.cloneRange();
    next.scrollIntoView({ behavior: "smooth", block: "start" });
    updatePageEstimate();
  }

  function renumberPages() {
    pages().forEach((sheet, index) => {
      sheet.dataset.page = index + 1;
      sheet.setAttribute("aria-label", `Página ${index + 1}`);
    });
  }

  function insertImage() {
    const input = $("imageInput");
    if (!input) return;
    rememberSelection();
    input.click();
  }

  function handleImage(file) {
    if (!file || !file.type.startsWith("image/")) return;
    readAsDataURL(file).then(data => {
      const target = editor();
      if (!target) return;
      target.focus();
      restoreSelection();
      document.execCommand("insertImage", false, data);
      rememberSelection();
      updatePageEstimate();
    }).catch(error => {
      console.error(error);
      alert("Não foi possível inserir esta imagem.");
    });
  }

  function updatePageEstimate() {
    if ($("estimatedPages")) $("estimatedPages").textContent = pages().length || 1;
  }

  async function exportPdf() {
    if (!editor()) return;
    if (!window.html2pdf) { alert("O exportador de PDF não carregou. Verifique sua conexão."); return; }
    const name = ($("documentTitle").value.trim() || "Meu documento").replace(/[\\/:*?"<>|]/g, "-");
    const clone = editor().cloneNode(true);
    clone.style.width = "auto";
    clone.style.padding = "0";
    clone.querySelectorAll(".document-page").forEach((sheet, index) => {
      sheet.style.margin = "0";
      sheet.style.boxShadow = "none";
      sheet.style.breakAfter = index < clone.querySelectorAll(".document-page").length - 1 ? "page" : "auto";
      sheet.style.pageBreakAfter = index < clone.querySelectorAll(".document-page").length - 1 ? "always" : "auto";
    });
    await html2pdf().set({
      margin: 0,
      filename: `${name}.pdf`,
      image: { type: "jpeg", quality: .98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      pagebreak: { mode: ["css", "legacy"] }
    }).from(clone).save();
  }

  function runAction(action) {
    switch (action) {
      case "open-pdf": openPicker(); break;
      case "download-pdf": downloadPdf(); break;
      case "print-pdf": printPdf(); break;
      case "zoom-in": zoomBy(.15); break;
      case "zoom-out": zoomBy(-.15); break;
      case "zoom-reset": zoom = 1; renderPages(); break;
      case "toggle-thumbnails": toggleThumbnails(); break;
      case "fullscreen":
        if (!document.fullscreenElement) document.querySelector(".reader-window")?.requestFullscreen?.();
        else document.exitFullscreen?.();
        break;
      case "copy-file-name":
        if (currentPdfName && navigator.clipboard?.writeText) navigator.clipboard.writeText(currentPdfName).catch(() => {});
        break;
      case "new-document": newDocument(); break;
      case "export-pdf": exportPdf(); break;
      case "insert-image": insertImage(); break;
      case "insert-page": insertPage(); break;
      case "align-left": execCommand("justifyLeft"); break;
      case "align-center": execCommand("justifyCenter"); break;
      case "align-right": execCommand("justifyRight"); break;
    }
    document.querySelectorAll(".mobile-menu-panel").forEach(panel => { panel.hidden = true; });
    $("readerMoreButton")?.setAttribute("aria-expanded", "false");
    $("creatorMoreButton")?.setAttribute("aria-expanded", "false");
    closeMenus();
  }

  function setupReader() {
    $("openPdfButton")?.addEventListener("click", openPicker);
    $("readerEmptyOpen")?.addEventListener("click", openPicker);
    $("previousPage")?.addEventListener("click", () => goToPage(currentPage - 1));
    $("nextPage")?.addEventListener("click", () => goToPage(currentPage + 1));
    $("pageNumber")?.addEventListener("change", event => goToPage(event.target.value));
    $("zoomIn")?.addEventListener("click", () => zoomBy(.15));
    $("zoomOut")?.addEventListener("click", () => zoomBy(-.15));
    $("printPdf")?.addEventListener("click", printPdf);
    $("closeThumbnails")?.addEventListener("click", toggleThumbnails);
    setupMobileMenu("readerMoreButton", "readerMobileMenu");
    const data = sessionStorage.getItem("retropdf_current_data");
    const name = sessionStorage.getItem("retropdf_current_name");
    if (data) loadPdf(data, name);
  }

  function setupCreator() {
    $("fontFamily")?.addEventListener("change", event => execCommand("fontName", event.target.value));
    $("fontSize")?.addEventListener("change", event => execCommand("fontSize", event.target.value));
    $("exportPdfButton")?.addEventListener("click", exportPdf);
    $("insertImageButton")?.addEventListener("click", insertImage);
    $("insertPageButton")?.addEventListener("click", insertPage);
    $("imageInput")?.addEventListener("change", event => {
      const file = event.target.files?.[0];
      if (file) handleImage(file);
      event.target.value = "";
    });
    editor()?.addEventListener("input", updatePageEstimate);
    editor()?.addEventListener("focusin", event => {
      const sheet = event.target.closest(".document-page");
      if (sheet) lastActivePage = sheet;
    });
    editor()?.addEventListener("keyup", rememberSelection);
    editor()?.addEventListener("mouseup", rememberSelection);
    document.addEventListener("selectionchange", rememberSelection);
    setupMobileMenu("creatorMoreButton", "creatorMobileMenu");
    updatePageEstimate();
  }

  document.addEventListener("DOMContentLoaded", () => {
    updateYear();
    setupMenus();
    setupAbout();
    renderRecent();

    if (new URLSearchParams(location.search).get("about") === "1") openAbout();

    $("openPdfButton")?.addEventListener("click", openPicker);
    $("openPdfCard")?.addEventListener("click", openPicker);
    $("clearRecentButton")?.addEventListener("click", () => {
      if (confirm("Deseja limpar a lista de documentos recentes?")) {
        localStorage.removeItem(RECENT_KEY);
        renderRecent();
      }
    });

    $("pdfFileInput")?.addEventListener("change", event => {
      const file = event.target.files?.[0];
      if (file) handleSelectedFile(file);
      event.target.value = "";
    });

    document.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click", () => runAction(button.dataset.action)));
    document.querySelectorAll("[data-command]").forEach(button => button.addEventListener("click", () => execCommand(button.dataset.command)));

    if (pageType === "reader") setupReader();
    if (pageType === "creator") setupCreator();

    document.addEventListener("keydown", event => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "o" && pageType !== "creator") { event.preventDefault(); openPicker(); }
      if (mod && key === "p" && pageType === "reader") { event.preventDefault(); printPdf(); }
      if (mod && key === "s" && pageType === "creator") { event.preventDefault(); exportPdf(); }
      if (mod && key === "n" && pageType === "creator") { event.preventDefault(); newDocument(); }
      if (mod && key === "z" && pageType === "creator") { event.preventDefault(); execCommand("undo"); }
      if (mod && key === "y" && pageType === "creator") { event.preventDefault(); execCommand("redo"); }
    });
  });
})();
