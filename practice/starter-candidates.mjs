import { proposalId } from "../src/protocol.mjs"

export function starterCandidates(staffGroup = "") {
    const staff = staffGroup ? staffGroup + " staff" : "staff"
    const personel = staffGroup ? staffGroup + " personelinin" : "Personelin"
    const examples = [
        { title: "Cover the annual vehicle entry sticker fee for " + staff + ".",
            titleTr: personel + " yıllık araç giriş etiketi (sticker) ücretini kurum karşılasın.", category: "administration" },
        { title: "Distribute New Year gifts to union members.",
            titleTr: "Yılbaşında sendika üyelerine hediye dağıtılsın.", category: "welfare" }
    ]
    return examples.map(({ title, titleTr, category }) => {
        const draft = { title, description: "", category }
        return { id: proposalId(draft), draft, titleTr }
    })
}
