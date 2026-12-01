const get = id => document.getElementById(id)
const labels = [...document.querySelectorAll("[data-en]")].map(el => [el, el.textContent])
const words = {
    setup: ["Henüz açık tur yok. Düzenleyicinin kurgusal seçmen anahtarlarını ve tur dosyasını hazırlaması bekleniyor.", "No round is open yet. The organizer is preparing the fictional voter credentials and public election setup."],
    open: ["Oylama açık. Her geçerli üyelik anahtarından ilk pusula sayılır.", "Voting is open. The first valid ballot for each credential counts."],
    closed: ["Oylama kapandı. Sonuç için sayım görevlilerinin doğrulaması bekleniyor.", "Voting has closed. The trustees must provide their shares for the tally."],
    published: ["Oylama kapandı. Toplam destek sayıları yayımlandı.", "Voting has closed. The aggregate support totals are published."],
    suppressed: ["Oylama kapandı. Katılım eşiğine ulaşılmadığı için sonuç yayımlanmayacak.", "Voting has closed. Participation was below the publication threshold."],
    accepted: ["Şifreli pusula kabul edildi.", "Your encrypted ballot was accepted."],
    "already-counted": ["Bu üyelik anahtarıyla daha önce oy kullanıldı.", "A ballot from this credential has already been accepted."],
    invalid: ["Pusula doğrulanamadı. Bu tur için oluşturulan şifreli pusula dosyasını seçin.", "The ballot could not be verified. Choose an encrypted ballot prepared for this round."],
    unavailable: ["Tur bilgisi alınamadı. Tekrar deneyin.", "The round could not be reached. Please try again."]
}
let round, message, busy = false
const options = {credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", redirect: "error"}
function render() {
    const en = location.hash === "#en", index = en ? 1 : 0
    document.documentElement.lang = en ? "en" : "tr"
    document.title = en ? "OrtakSes · Secret ballot" : "OrtakSes · Gizli oylama"
    for (const [el, tr] of labels) el.textContent = en ? el.dataset.en : tr
    get("language").textContent = en ? "Türkçe" : "English"
    get("language").lang = en ? "tr" : "en"
    get("message").textContent = message ? words[message][index] : ""
    if (round) get("host-keys").hidden = round.hostHeldDemoKeys !== true
    get("submission").hidden = round?.phase !== "open"
    if (!round) return
    get("phase").textContent = words[round.phase][index]
    if (round.phase === "setup") return
    get("name").textContent = round.name
    get("question").textContent = round.question
    get("fingerprint").textContent = round.fingerprint

    get("archive").hidden = !["closed", "published"].includes(round.phase)
    get("cast").disabled = busy
    get("options").replaceChildren(...round.options.map((label, i) => {
        const item = document.createElement("li")
        item.textContent = round.totals ? label + " · " + round.totals[i] : label
        return item
    }))
}
async function refresh() {
    try {
        const reply = await fetch("api/round", options)
        if (!reply.ok) throw new Error()
        round = await reply.json()
        if (message === "unavailable") message = ""
    } catch { round = undefined; get("phase").textContent = ""; message = "unavailable" }
    render()
}
get("language").onclick = () => { location.hash = location.hash === "#en" ? "tr" : "en" }
window.addEventListener("hashchange", render)
get("form").onsubmit = async event => {
    event.preventDefault()
    const file = get("file").files[0]
    if (busy || !file) return
    busy = true
    render()
    try {
        if (file.size > 2 * 1024 * 1024) throw new SyntaxError()
        const body = await file.text()
        // Catch mistaken selection of the plaintext choice file or credential locally.
        const parsed = JSON.parse(body)
        if (typeof parsed?.credential !== "string" || !parsed.signature || !Array.isArray(parsed.answers)) throw new SyntaxError()
        const reply = await fetch("api/ballot", {...options, method: "POST", headers: {"Content-Type": "application/json"}, body})
        const outcome = await reply.text()
        message = Object.hasOwn(words, outcome) ? outcome : "unavailable"
        if (message === "accepted" || message === "already-counted") get("form").reset()
    } catch (error) { message = error instanceof SyntaxError ? "invalid" : "unavailable" }
    finally { busy = false; await refresh() }
}
window.addEventListener("focus", refresh)
render()
refresh()
