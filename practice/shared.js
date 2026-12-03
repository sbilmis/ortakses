const get = id => document.getElementById(id)
const choose = (en, tr) => turkish ? tr : en
const translated = [...document.querySelectorAll("[data-en]")].map(el => [el, el.textContent])
const seededTitles = {
    "proposal-001": "Ortak bir bakım takvimi yayımlansın.",
    "proposal-002": "Sessiz bir çalışma alanı sağlansın.",
    "proposal-003": "Uzaktan çalışma imkanı sağlansın."
}
let turkish = location.hash !== "#en"
const sealedSupport = document.body.dataset.directSupport === "sealed"
const directSupport = sealedSupport || document.body.dataset.directSupport === "on"
const confirmationVersions = new Map()
function confirmationKey(proposal) { return "ortakses/confirmed/" + state.boardId + "/" + proposal }
function supportVersion(proposal) {
    const key = confirmationKey(proposal)
    let version = confirmationVersions.get(key) || 0
    try {
        const saved = Number(localStorage.getItem(key))
        if (Number.isSafeInteger(saved)) version = Math.max(saved, version)
    } catch { /* The server also returns the current revision on retry. */ }
    return version
}
let state, round, busy = false, message = "", pollSequence = 0
const messages = {
    accepted: ["Support recorded.", "Desteğiniz kaydedildi."],
    withdrawn: ["Your support was withdrawn.", "Desteğiniz geri alındı."],
    changed: ["This support changed. Check its current state before trying again.", "Destek durumu değişti. Tekrar denemeden önce güncel durumu kontrol edin."],
    duplicate: ["This browser has already supported this proposal.", "Bu tarayıcıdan bu talebe daha önce destek verildi."],
    created: ["Your candidate is now on the shared board.", "Aday talebiniz ortak panoya eklendi."],
    exists: ["This request is already on the board.", "Bu talep zaten panoda."],
    closed: ["This candidate has already been removed.", "Bu aday talep daha önce kaldırıldı."],
    limit: ["This browser has already submitted a candidate.", "Bu tarayıcıdan daha önce bir aday talep gönderildi."],
    invalid: ["The board could not accept this request. Refresh and check the item.", "Bu istek kabul edilemedi. Panoyu yenileyip talebi kontrol edin."],
    storage: ["Allow this site to store a voting key in your browser, then try again.", "Oy anahtarının kaydedilmesi için tarayıcıda site depolamasına izin verip tekrar deneyin."],
    unavailable: ["Could not load the latest board. Try again.", "Panonun güncel durumu yüklenemedi. Tekrar deneyin."],
    uncertain: ["Could not confirm your submission. Retrying from this browser is safe.", "Gönderiminiz doğrulanamadı. Aynı tarayıcıdan tekrar deneyebilirsiniz."]
}
function titleOf(item) { return (turkish && (item.titleTr || seededTitles[item.id])) || item.title }
function render() {
    document.documentElement.lang = turkish ? "tr" : "en"
    document.title = choose("OrtakSes · Shared trial board", "OrtakSes · Ortak talep panosu")
    for (const [el, tr] of translated) el.textContent = choose(el.dataset.en, tr)
    get("language").textContent = choose("Türkçe", "English")
    const booth = get("ballot-link")
    if (get("demo-tab")) get("demo-tab").hash = turkish ? "" : "en"
    if (booth) booth.hash = turkish ? "" : "en"
    get("language").lang = choose("tr", "en")
    get("status").textContent = message ? choose(...messages[message]) : ""
    get("retry").hidden = !["unavailable", "uncertain", "invalid"].includes(message)
    get("open-proposal").disabled = !state || busy
    get("publish").disabled = !state || busy
    if (!state) return
    const focused = document.activeElement?.dataset.proposal
    const proposals = [], candidates = [], ranks = []
    for (const item of state.catalog) {
        const pending = item.stage === "candidate"
        const article = get("card").content.firstElementChild.cloneNode(true)
        article.querySelector("h3").textContent = titleOf(item)
        article.querySelector(".category").textContent = [...get("proposal-category").options].find(option => option.value === item.category)?.textContent || ""
        article.querySelector(".reason").textContent = item.description
        if (directSupport) {
            article.querySelector(".count b").textContent = item.count
            article.querySelector(".unit").textContent = pending ? choose("of 11 supporters", "/ 11 destek") : choose("recorded support", "kayıtlı destek")
        } else {
            article.querySelector(".count").remove()
        }
        if (pending) article.querySelector(".deadline").textContent = choose("Expiry date · ", "Son tarih · ") + item.expiresOn + " (UTC)"
        const button = article.querySelector("button")
        button.dataset.proposal = item.id
        const revision = sealedSupport ? supportVersion(item.id) : 0
        const confirmed = revision % 2 === 1
        button.disabled = busy
        button.dataset.revision = revision
        button.textContent = confirmed ? choose("Undo support", "Desteği geri al") : choose("Support", "Destekle")
        button.setAttribute("aria-label", button.textContent + " · " + titleOf(item))
        const label = article.querySelector(".supported-label")
        label.hidden = !confirmed
        label.textContent = choose("Supported", "Desteklendi")
        if (!directSupport) button.remove()
        if (pending) candidates.push(article)
        else { proposals.push(article); if (directSupport) ranks.push({ title: titleOf(item), count: item.count }) }
    }
    get("proposal-list").replaceChildren(...proposals)
    get("candidate-list").replaceChildren(...candidates)
    get("no-candidates").hidden = candidates.length > 0
    if (booth) {
        const phases = {
            setup: choose("The encrypted round is being prepared.", "Şifreli oylama hazırlanıyor."),
            open: choose("Voting is open. Totals are hidden until the tally is released.", "Oylama açık. Sayım yayımlanana kadar destek sayıları gizlidir."),
            closed: choose("Voting has closed. The tally is awaiting release.", "Oylama kapandı. Sayımın yayımlanması bekleniyor."),
            suppressed: choose("Participation was below the publication threshold.", "Katılım, sonuçları yayımlama eşiğinin altında kaldı."),
            published: choose("Final totals from the encrypted ballots.", "Şifreli pusulaların kesin sayım sonucu.")
        }
        get("round-status").textContent = phases[round?.phase] || choose("Round status is unavailable.", "Oylama bilgisi alınamadı.")
        if (round?.phase === "published") {
            for (const [i, title] of round.options.entries()) ranks.push({ title, count: Number(round.totals[i]) })
        }
    }
    ranks.sort((a, b) => b.count - a.count)
    get("chart-bars").replaceChildren(...ranks.map(item => {
        const row = document.createElement("li"), label = document.createElement("span")
        const count = document.createElement("strong"), bar = document.createElement("meter")
        label.textContent = item.title
        count.textContent = item.count
        bar.max = Math.max(1, ranks[0].count)
        bar.value = item.count
        bar.setAttribute("aria-hidden", "true")
        row.append(label, count, bar)
        return row
    }))
    get("support-chart").hidden = !booth && !ranks.some(item => item.count)
    if (focused && !busy) document.querySelector('button[data-proposal="' + CSS.escape(focused) + '"]')?.focus({ preventScroll: true })
}

// IndexedDB serializes these read/write transactions across tabs. Commit the
// independent random key before sending it, so a lost reply can be retried.
let keyDatabase
function votingKey(scope) {
    keyDatabase ??= new Promise((resolve, reject) => {
        const open = indexedDB.open("ortakses-shared-trial", 1)
        open.onupgradeneeded = () => open.result.createObjectStore("keys")
        open.onerror = () => reject(open.error)
        open.onsuccess = () => resolve(open.result)
    }).catch(error => { keyDatabase = undefined; throw error })
    return keyDatabase.then(db => new Promise((resolve, reject) => {
        const tx = db.transaction("keys", "readwrite")
        const store = tx.objectStore("keys"), existing = store.get(scope)
        let value
        existing.onsuccess = () => {
            value = existing.result
            if (!value) {
                value = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("")
                store.add(value, scope)
            }
        }
        tx.oncomplete = () => resolve(value)
        tx.onabort = () => reject(tx.error)
    }))
}
const network = { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", redirect: "error" }
async function refresh() {
    if (busy || (state && document.hidden)) return
    const sequence = ++pollSequence
    try {
        const [response, currentRound] = await Promise.all([
            fetch("api/board", network),
            get("ballot-link") ? fetch("secret-ballot/api/round", network)
                .then(reply => reply.ok ? reply.json() : null).catch(() => null) : null
        ])
        if (!response.ok) throw new Error()
        const data = await response.json()
        if (sequence !== pollSequence) return
        if (JSON.stringify(state) === JSON.stringify(data) && JSON.stringify(round) === JSON.stringify(currentRound) && message !== "unavailable") return
        round = currentRound
        state = data
        if (message === "unavailable") message = ""
    } catch {
        if (sequence !== pollSequence) return
        message = "unavailable"
    }
    render()
}
async function submit(path, scope, payload) {
    if (!state || busy) return
    ++pollSequence
    busy = true
    render()
    let ticket
    try {
        ticket = await votingKey([state.boardId, scope])
        const sealed = sealedSupport && path === "support"
        const envelope = JSON.stringify({ ...payload, boardId: state.boardId, ticket })
        let body = envelope
        if (sealed) {
            const key = await crypto.subtle.importKey("jwk", state.publicKey, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"])
            body = await crypto.subtle.encrypt("RSA-OAEP", key, new TextEncoder().encode(envelope))
        }
        const response = await fetch(sealed ? "api/support-sealed" : "api/" + path, { ...network, method: "POST",
            headers: { "Content-Type": sealed ? "application/octet-stream" : "application/json" }, body })
        const data = await response.json()
        if (!response.ok && data.result !== "invalid") throw new Error()
        message = Object.hasOwn(messages, data.result) ? data.result : "uncertain"
        if (data.catalog) state = { boardId: data.boardId, catalog: data.catalog, publicKey: data.publicKey }
        if (sealed && Number.isSafeInteger(data.revision) && data.revision >= 0) {
            const key = confirmationKey(payload.proposal)
            const local = supportVersion(payload.proposal)
            if (local === payload.revision || data.revision > local) {
                confirmationVersions.set(key, data.revision)
                try { localStorage.setItem(key, String(data.revision)) } catch { /* Keep the receipt in this tab. */ }
            }
        }
        if (message === "created") {
            get("proposal-form").reset()
            toggleForm(false)
        }
    } catch { message = ticket ? "uncertain" : "storage" }
    finally { busy = false; render(); if (sealedSupport) await refresh() }
}
for (const section of ["proposal-list", "candidate-list"]) get(section).onclick = event => {
    const button = event.target.closest("button[data-proposal]")
    if (!directSupport || !button) return
    const { proposal } = button.dataset
    const revision = Number(button.dataset.revision)
    const payload = sealedSupport ? { proposal, revision, intent: revision % 2 ? "withdraw" : "support" } : { proposal }
    submit("support", "support/" + proposal, payload)
}
function toggleForm(open) {
    get("proposal-form").hidden = !open
    get("open-proposal").setAttribute("aria-expanded", String(open))
    if (open) get("proposal-title").focus()
}
get("open-proposal").onclick = () => toggleForm(get("proposal-form").hidden)
get("cancel-proposal").onclick = () => { toggleForm(false); get("open-proposal").focus() }
get("proposal-form").onsubmit = event => {
    event.preventDefault()
    submit("candidates", "publish", { draft: { title: get("proposal-title").value.trim().normalize("NFC"),
        description: get("proposal-description").value.trim().normalize("NFC"), category: get("proposal-category").value } })
}
get("language").onclick = () => { location.hash = turkish ? "en" : "tr" }
window.addEventListener("hashchange", () => {
    turkish = location.hash !== "#en"
    render()
})
get("retry").onclick = refresh
document.addEventListener("visibilitychange", refresh)
window.addEventListener("pageshow", event => { if (event.persisted) refresh() })
window.addEventListener("storage", event => {
    if (sealedSupport && event.key?.startsWith("ortakses/confirmed/")) { render(); refresh() }
})
window.addEventListener("focus", refresh)
setInterval(refresh, 15000)
render()
refresh()
