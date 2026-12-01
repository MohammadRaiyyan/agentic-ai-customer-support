import z from "zod";
import {MODEL,ai} from "../gemini";

const COMPLAIN = "Headphones from ORD-1001 arrived broken. Refund me today!"

// Plain call: Text in, Text out
const reply = await ai.models.generateContent({
    model:MODEL,
    contents:COMPLAIN
})

console.log(reply.text);

const askAgain = await ai.models.generateContent({
    model:MODEL,
    contents: 'Which order did I just mention?'
})

console.log(askAgain.text);

const askAgainWithContext = await ai.models.generateContent({
    model:MODEL,
    contents:[
        { role: 'user', parts: [{ text: COMPLAIN }] },
        { role: 'model', parts: [{ text: reply.text ?? '' }] },
        { role: 'user', parts: [{ text: 'Which order did I just mention?' }] },
    ]
})

console.log(askAgainWithContext.text);

// Structured output: Allow model to fill the schema to help using in the code.

const ticket = z.object({
    intent:z.enum(["refund","shipping","warranty","other"]),
    orderId:z.string().nullable()
})

const triage = await ai.models.generateContent({
    model:MODEL,
    contents:COMPLAIN,
    config:{
        responseMimeType:"application/json",
        responseJsonSchema: z.toJSONSchema(ticket)
    }
})

console.log(ticket.parse(JSON.parse(triage.text ?? "{}")))