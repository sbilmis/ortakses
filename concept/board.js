const get = id => document.getElementById(id)
const staticLabels = Array.from(document.querySelectorAll("[data-en]"), el => [el, el.textContent])
const rows = []
let english, status = null

function renderRow(row) {
    row.count.textContent = row.total + (english ? " supporters" : " destek")
    row.label.hidden = !row.supported
    row.label.textContent = english ? "Supported" : "Desteklendi"
    row.button.textContent = row.supported ? (english ? "Undo support" : "Desteği geri al") : (english ? "Support" : "Destekle")
    row.button.setAttribute("aria-label", row.button.textContent + " · " + row.title.textContent)
}
function announce(tr, en) {
    status = { tr, en }
    get("status").textContent = english ? en : tr
}
function attach(item) {
    const count = item.querySelector(".count")
    const row = { title: item.querySelector("h3"), count, total: Number(count.textContent), supported: false, label: document.createElement("span"), button: document.createElement("button") }
    row.button.type = "button"
    row.button.onclick = () => {
        row.supported = !row.supported
        row.total += row.supported ? 1 : -1
        renderRow(row)
        if (!row.supported) {
            announce("Desteğiniz örnek panodan geri alındı.", "Your support was withdrawn from the demo board.")
        } else if (item.parentElement === get("candidates") && row.total >= 11) {
            get("proposals").append(item)
            announce("Talep örnek panoda Öneriler bölümüne taşındı.", "The request moved to Proposals on your demo board.")
        } else announce("Desteğiniz örnek panoya eklendi.", "Your support was added to your demo board.")
    }
    const actions = document.createElement("div")
    actions.className = "support-action"
    row.label.className = "supported-label"
    actions.append(row.label, row.button)
    item.append(actions)
    rows.push(row)
    renderRow(row)
}
function translate() {
    english = location.hash === "#en"
    document.documentElement.lang = english ? "en" : "tr"
    document.title = english ? "OrtakSes · Demo board" : "OrtakSes · Örnek talep panosu"
    if (location.pathname === "/demo/") {
        get("board-tabs").hidden = false
        get("live-tab").hash = english ? "en" : ""
    }
    get("language").textContent = english ? "Türkçe" : "English"
    get("language").lang = english ? "tr" : "en"
    get("language").hash = english ? "tr" : "en"
    for (const [el, tr] of staticLabels) el.textContent = english ? el.dataset.en : tr
    for (const row of rows) renderRow(row)
    if (status) get("status").textContent = english ? status.en : status.tr
}
function showForm(show) {
    get("draft").hidden = !show
    get("add").setAttribute("aria-expanded", String(show))
    get(show ? "text" : "add").focus()
}
get("draft").onsubmit = event => {
    event.preventDefault()
    const value = get("text").value.trim()
    if (!value) { get("text").focus(); return }
    const item = document.createElement("li"), title = document.createElement("h3"), count = document.createElement("span")
    title.textContent = value
    title.dir = "auto"
    count.className = "count"
    count.textContent = "0"
    item.append(title, count)
    get("candidates").append(item)
    attach(item)
    get("draft").reset()
    showForm(false)
    announce("Talep örnek panonuza eklendi.", "The request was added to your demo board.")
}
get("cancel").onclick = () => showForm(false)
get("add").onclick = () => showForm(get("draft").hidden)
get("add").hidden = false
window.addEventListener("hashchange", translate)
translate()
document.querySelectorAll("li").forEach(attach)
