import { Content, FunctionCall, FunctionDeclaration,GenerateContentConfig,ToolConfig } from "@google/genai";
import { ai, MODEL } from "../gemini";
import { db } from "../db";
import { orders } from "../db/schema";
import { eq } from "drizzle-orm";

const getOrder:FunctionDeclaration ={
    name:"get_order",
    description:"Get the item, status and total of one order by its id.",
    parametersJsonSchema:{
        type:"object",
        required:["orderId"],
        properties:{
            orderId:{type:"string",description:"Like ORD-1001"}
        }
    }
}

const config:GenerateContentConfig = {
    tools:[{
        functionDeclarations: [getOrder]
    }]
}

const history:Content[] = [
    {role:"user",parts:[{text:"Has my order ORD-999 shipped yet?"}]}
]

// Call 1: The model replies with a function call instead of text
const first = await ai.models.generateContent({
    model:MODEL,
    contents:history,
    config:config
})

const call = first.functionCalls![0];

const [order] = await db.select().from(orders).where(eq(orders.id,String(call?.args?.orderId)))

history.push(first.candidates![0]!.content!);
console.log("first.candidates![0]!.content!",first.candidates![0]!.content!)
console.log("After First content history",JSON.stringify(history))
history.push({
    role:"user",
    parts:[
        {
            functionResponse:{id:call?.id,name:call?.name,response:{output:order}}
        }
    ]
})

console.log("Used args After First content history",JSON.stringify(history))

const second = await ai.models.generateContent({
    model:MODEL,
    contents:history,
    config
})

console.log(second, second.text)



const configForToolCallButAskingSomethingElse = await ai.models.generateContent({
    model:MODEL,
    contents:"What is the weather in Pune ?",
    config
})
console.log("Random question for tool call config",configForToolCallButAskingSomethingElse.text)
