const get = id => document.getElementById(id)
const cards = new Map()
function registerCard(article, draft) {
    const button = article.querySelector("button")
    cards.set(button.dataset.proposal, {
        button, draft, article, title: article.querySelector("h3"), count: article.querySelector(".count b")
    })
}
for (const article of get("proposal-list").querySelectorAll("article")) registerCard(article)
let examples
let published = false
const translations = [...document.querySelectorAll("[data-tr]")].map(el => [el, el.textContent])
let history = []
const identifiers = new Map()
let simulatedCount = 0
let cohortSize = 0
let turkish = false
let worker, ready = false, busy = false, broken = false, status = ""
const msg = {
    loading: ["Preparing the cohort and checking proving files…", "Üyeler hazırlanıyor ve ispat dosyaları denetleniyor…"],
    ready: ["The practice round is ready. Add a candidate or support a proposal.", "Deneme hazır. Aday talep ekleyin veya bir öneriyi destekleyin."],
    proving: ["Generating and verifying a proof on this device…", "İspat bu cihazda üretiliyor ve doğrulanıyor…"],
    accepted: ["Accepted. One support recorded.", "Kabul edildi. Bir destek kaydedildi."],
    duplicate: ["Duplicate. The count stays the same.", "Yinelenen oy. Destek sayısı değişmedi."],
    invalid: ["Non-member rejected. The count stays the same.", "Üye olmayan kişi reddedildi. Destek sayısı değişmedi."],
    publishing: ["Proving membership to add your proposal…", "Önerinizi eklemek için üyeliğiniz doğrulanıyor…"],
    created: ["Candidate added anonymously with zero support.", "Aday talep anonim olarak eklendi. Başlangıçtaki destek sayısı sıfırdır."],
    exists: ["This proposal is already on the board.", "Bu öneri zaten listede."],
    limit: ["You have used your proposal slot for this practice round.", "Bu deneme turundaki öneri hakkınızı kullandınız."],
    invalidContent: ["Check the title, category and reason, then try again.", "Başlığı, kategoriyi ve gerekçeyi kontrol edip yeniden deneyin."],
    invalidPublication: ["The publication proof was rejected.", "Öneri ekleme ispatı reddedildi."],
    closed: ["This candidate has already been removed this round.", "Bu aday talep bu turda kaldırılmış."],
    simulating: ["Generating proofs for nine other practice members…", "Diğer dokuz örnek üye için ispat üretiliyor…"],
    simulated: ["Additional practice supports recorded", "Kaydedilen ek deneme desteği"],
    promoted: ["10 distinct members supported this candidate. It is now in Proposals.", "Bu talebi 10 farklı üye destekledi. Artık Öneriler bölümünde."],
    advanced: ["The candidate expired and its text and supports were removed.", "Aday talebin süresi doldu. Metni ve destekleri silindi."],
    unavailable: ["This candidate is no longer available.", "Bu aday talep artık listede değil."],
    error: ["Practice could not finish. Restart the round to retry.", "Deneme tamamlanamadı. Yeniden başlatıp tekrar deneyin."]
}
function addMemberCard({ id, title, category, description }) {
    if (cards.has(id)) return
    const article = get("member-card").content.firstElementChild.cloneNode(true)
    article.querySelector("h3").textContent = title
    article.querySelector(".reason").textContent = description
    article.querySelector(".reason").hidden = !description
    for (const control of article.querySelectorAll("button")) control.dataset.proposal = id
    registerCard(article, { title, category, description })
}
function syncCatalog(catalog) {
    const live = new Set(catalog.map(item => item.id))
    for (const [id, card] of cards) {
        if (!live.has(id)) {
            card.article.remove()
            cards.delete(id)
            identifiers.delete(id)
        }
    }
    history = history.filter(row => live.has(row.proposal))
    for (const item of catalog) {
        if (!cards.has(item.id)) addMemberCard(item)
        const card = cards.get(item.id)
        card.stage = item.stage
        card.expiresOn = item.expiresOn
        card.count.textContent = item.count
        const parent = get(item.stage === "candidate" ? "candidate-list" : "proposal-list")
        if (card.article.parentNode !== parent) parent.append(card.article)
    }
    get("no-candidates").hidden = get("candidate-list").childElementCount > 0
}
function drawSupportChart() {
    const proposals = Array.from(cards.values()).filter(card => card.stage !== "candidate")
        .map(card => ({ title: card.title.textContent, count: Number(card.count.textContent) }))
    const visible = proposals.some(proposal => proposal.count > 0)
    get("support-chart").hidden = !visible
    if (!visible) return

    // The ballot keeps its original order. Equal counts retain that order in the chart.
    proposals.sort((a, b) => b.count - a.count)
    const rows = proposals.map(({ title, count }) => {
        const row = document.createElement("li")
        const label = document.createElement("span")
        label.textContent = title
        const total = document.createElement("strong")
        total.textContent = count
        const bar = document.createElement("meter")
        bar.setAttribute("aria-hidden", "true")
        bar.max = cohortSize
        bar.value = count
        row.append(label, total, bar)
        return row
    })
    get("chart-bars").replaceChildren(...rows)
    get("chart-maximum").textContent = turkish ? cohortSize + " üye" : cohortSize + " members"
    get("chart-tie").hidden = proposals[0].count !== proposals[1].count
}
function draw() {
    const lang = Number(turkish)
    document.documentElement.lang = turkish ? "tr" : "en"
    document.title = turkish ? "OrtakSes · Deneme oylaması" : "OrtakSes · Practice round"
    for (const [el, en] of translations) el.textContent = turkish ? el.dataset.tr : en
    get("language").textContent = turkish ? "English" : "Türkçe"
    get("language").lang = turkish ? "en" : "tr"
    get("status").textContent = status ? msg[status][lang] : ""
    if (status === "simulated") get("status").textContent += " · " + simulatedCount
    get("start").hidden = ready && !broken
    get("start").disabled = busy || (!examples && !broken)
    if (broken) get("start").textContent = turkish ? "Yeniden başlat" : "Restart practice"
    const disabled = !ready || busy || broken
    for (const card of cards.values()) {
        card.button.disabled = disabled
        if (card.draft) {
            card.title.textContent = (turkish && card.title.dataset.tr) || card.draft.title
            card.button.textContent = turkish ? "Destekle" : "Support"
            const pending = card.stage === "candidate"
            const unit = card.article.querySelector(".unit")
            unit.textContent = pending ? (turkish ? "/ 10 destek" : "of 10 supporters") : (turkish ? "kayıtlı destek" : "recorded support")
            const deadline = card.article.querySelector(".deadline")
            deadline.hidden = !pending || !card.expiresOn
            const simulation = card.article.querySelector(".simulation")
            simulation.hidden = !pending || !ready
            if (pending && card.expiresOn) {
                const day = new Intl.DateTimeFormat(turkish ? "tr" : "en", { dateStyle: "medium", timeZone: "UTC" })
                    .format(new Date(card.expiresOn + "T00:00:00Z"))
                deadline.textContent = turkish ? "Son destek günü " + day + " (UTC)" : "Last day to support · " + day + " (UTC)"
                simulation.querySelector("summary").textContent = turkish ? "Deneme kontrolleri" : "Practice controls"
                const batch = simulation.querySelector('[data-action="simulate"]')
                batch.textContent = turkish ? "Diğer 9 üyeyle destekle" : "Simulate 9 other supporters"
                batch.disabled = disabled
                const advance = simulation.querySelector('[data-action="advance"]')
                advance.textContent = turkish ? "Son destek gününü geç" : "Jump past the deadline"
                advance.disabled = disabled
            }
            card.article.querySelector(".category").textContent = get("proposal-category")
                .querySelector('option[value="' + card.draft.category + '"]').textContent
        }
    }
    drawSupportChart()
    get("outsider").disabled = disabled
    get("open-proposal").disabled = disabled || published
    get("publish").disabled = disabled || published
    get("cancel-proposal").disabled = busy
    for (const id of ["proposal-title", "proposal-description", "proposal-category"]) get(id).disabled = busy
    get("empty").hidden = history.length > 0
    get("results").replaceChildren(...history.map(row => {
        const li = document.createElement("li")
        li.textContent = cards.get(row.proposal).title.textContent + " " + msg[row.result][lang]
        return li
    }))
    get("identifiers").hidden = identifiers.size === 0
    const cells = []
    for (const [proposal, code] of identifiers) {
        const dt = document.createElement("dt"), dd = document.createElement("dd")
        dt.textContent = cards.get(proposal).title.textContent
        dd.textContent = code
        cells.push(dt, dd)
    }
    get("codes").replaceChildren(...cells)
}
function fail() {
    broken = true
    busy = false
    status = "error"
    worker?.terminate()
    draw()
}
function receive({ data }) {
    busy = false
    if (data.result === "error") return fail()
    const wasCandidate = cards.get(data.proposal)?.stage === "candidate"
    syncCatalog(data.catalog)
    const current = cards.get(data.proposal)
    const promoted = wasCandidate && current?.stage === "proposal"
    if (data.result !== "refreshed") status = data.result
    if (data.result === "ready") {
        cohortSize = data.members
        ready = true
    } else if (data.action === "publish") {
        if (data.result === "invalid") status = "invalidPublication"
        if (data.result === "created" || data.result === "limit") {
            published = true
            toggleForm(false)
            get("proposal-form").reset()
        }
    } else if (data.action === "support" || data.action === "outsider") {
        if (current) {
            history.push({ result: data.result, proposal: data.proposal })
            if (data.nullifier && data.result !== "invalid") identifiers.set(data.proposal, data.nullifier)
        } else status = "unavailable"
    } else if (data.result === "simulated") simulatedCount = data.accepted
    if (promoted) status = "promoted"
    draw()
    if (data.result === "created" || promoted) current?.title.focus()
    if (data.result === "advanced") get("candidates").focus()
}
function send(action, proposal, draft) {
    busy = true
    if (action !== "refresh") status = ({ start: "loading", publish: "publishing", simulate: "simulating", advance: "" })[action] ?? "proving"
    draw()
    worker.postMessage(action === "start" ? { action, examples } : { action, proposal, draft })
}
get("start").onclick = () => {
    if (broken) return location.reload()
    try {
        worker = new Worker("round.js")
        worker.onerror = fail
        worker.onmessage = receive
        send("start")
    } catch { fail() }
}
get("outsider").onclick = () => send("outsider", "proposal-001")
for (const id of ["candidate-list", "proposal-list"]) get(id).onclick = event => {
    const button = event.target.closest("button[data-proposal]")
    if (button && !button.disabled) send(button.dataset.action || "support", button.dataset.proposal, cards.get(button.dataset.proposal).draft)
}
function toggleForm(open) {
    get("proposal-form").hidden = !open
    get("open-proposal").setAttribute("aria-expanded", String(open))
    if (open) get("proposal-title").focus()
}
get("open-proposal").onclick = () => toggleForm(get("proposal-form").hidden)
get("cancel-proposal").onclick = () => {
    toggleForm(false)
    get("open-proposal").focus()
}
get("proposal-form").onsubmit = event => {
    event.preventDefault()
    if (!ready || busy || published || broken) return
    const draft = {
        title: get("proposal-title").value.trim().normalize("NFC"),
        category: get("proposal-category").value,
        description: get("proposal-description").value.trim().normalize("NFC")
    }
    send("publish", undefined, draft)
}
get("language").onclick = () => { turkish = !turkish; draw() }

function refreshCandidates() {
    if (ready && !busy && !broken && !document.hidden && get("candidate-list").childElementCount) send("refresh")
}
document.addEventListener("visibilitychange", refreshCandidates)
setInterval(refreshCandidates, 60000)

async function loadExamples() {
    const response = await fetch("candidates.json", { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" })
    if (!response.ok) throw new Error("candidate list unavailable")
    const items = await response.json()
    for (const { id, draft, titleTr } of items) {
        addMemberCard({ id, ...draft })
        const card = cards.get(id)
        card.title.dataset.tr = titleTr
        card.stage = "candidate"
        get("candidate-list").append(card.article)
    }
    examples = items
    get("no-candidates").hidden = items.length > 0
    draw()
}
loadExamples().catch(fail)
