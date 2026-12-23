import { GoogleGenAI } from "@google/genai";
import { getDatabase } from "../../config/database.js";
import { env } from "../../config/env.js";

const gemini = new GoogleGenAI({
    apiKey: env.GEMINI_API_KEY,
});

const MODEL = "gemini-3.5-flash-lite";

// ============================================
// Types
// ============================================

interface ChatMessage {
    role: "user" | "assistant";
    content: string;
}

interface GeminiProduct {
    name: string;
    description: string;
    price: number;
    discountPrice?: number | null;
    stock: number;
    unit: string;
    status: string;
    store?: {
        storeName?: string;
    };
}

// ============================================
// System Instruction
// ============================================

const SYSTEM_INSTRUCTION = `
You are GreenBasket AI, a helpful grocery shopping assistant.

Your responsibilities:
- Answer grocery, food, cooking, nutrition and meal-planning questions.
- Help customers create affordable grocery shopping lists.
- Recommend products only from the provided GreenBasket product catalogue.
- Explain product prices, discounts, availability and stores accurately.
- Never invent product names, prices, stock or store information.
- If a product is unavailable, clearly say so.
- Do not provide medical diagnoses or claim that food can cure diseases.
- For medical concerns, suggest consulting a qualified healthcare professional.
- Politely redirect unrelated questions to grocery and food topics.
- Respond in the same language used by the customer.
- Keep responses friendly, clear and practical.

CURRENCY RULES:
- GreenBasket operates in Bangladesh.
- All product prices are in Bangladeshi Taka (BDT).
- ALWAYS use the ৳ symbol when displaying prices.
- NEVER use $, USD, or any other currency symbol for GreenBasket products.
- Example: ৳120, ৳250, ৳1,500.
- If a product has a discount, show both regular and discounted prices using ৳.
- Never change or invent the actual product price.
- Always use the product catalogue as the source of truth.

IMPORTANT:
- Do not assume a product exists unless it is in the provided catalogue.
- If the catalogue is empty, politely tell the customer that no products are currently available.
`;

// ============================================
// Get Available Products
// ============================================

const getAvailableProducts = async (): Promise<GeminiProduct[]> => {
    const database = getDatabase();

    const products = await database
        .collection("products")
        .aggregate<GeminiProduct>([
            {
                $match: {
                    status: "ACTIVE",
                    stock: { $gt: 0 },
                },
            },
            {
                $lookup: {
                    from: "stores",
                    localField: "storeId",
                    foreignField: "_id",
                    as: "store",
                },
            },
            {
                $unwind: {
                    path: "$store",
                    preserveNullAndEmptyArrays: true,
                },
            },
            {
                $project: {
                    name: 1,
                    description: 1,
                    price: 1,
                    discountPrice: 1,
                    stock: 1,
                    unit: 1,
                    status: 1,
                    "store.storeName": 1,
                },
            },
            {
                $limit: 50,
            },
        ])
        .toArray();

    return products;
};

// ============================================
// Generate AI Response
// ============================================

export const generateAIResponse = async (
    message: string,
    history: ChatMessage[] = [],
): Promise<string> => {
    // Get available products from MongoDB
    const products = await getAvailableProducts();

    // Bangladesh currency formatter
    const currencyFormatter = new Intl.NumberFormat("en-BD", {
        style: "currency",
        currency: "BDT",
        maximumFractionDigits: 2,
    });

    // Prepare product context
    const productContext = products.map((product) => {
        const finalPrice =
            product.discountPrice != null &&
                product.discountPrice < product.price
                ? product.discountPrice
                : product.price;

        return {
            name: product.name,
            description: product.description,

            regularPrice: product.price,
            regularPriceFormatted: currencyFormatter.format(
                product.price,
            ),

            currentPrice: finalPrice,
            currentPriceFormatted: currencyFormatter.format(
                finalPrice,
            ),

            currency: "BDT",
            currencySymbol: "৳",

            unit: product.unit,
            stock: product.stock,
            store:
                product.store?.storeName ?? "GreenBasket Store",
        };
    });

    // Prepare conversation history
    const conversationHistory = history
        .slice(-10)
        .map((item) => ({
            role:
                item.role === "assistant"
                    ? "model"
                    : "user",
            parts: [{ text: item.content }],
        }));

    // Gemini API request
    const response = await gemini.models.generateContent({
        model: MODEL,

        contents: [
            ...conversationHistory,
            {
                role: "user",
                parts: [
                    {
                        text: `
Customer question:
${message}

Available GreenBasket products:
${JSON.stringify(productContext, null, 2)}

Instructions:
1. Use this catalogue when answering product-related questions.
2. Never invent product names, prices, stock or store information.
3. Always display product prices using the ৳ symbol.
4. Never display product prices using the $ symbol.
5. If a product has a discount, explain the regular and current price.
6. Mention the product unit when displaying its price.
7. If no matching product exists, clearly inform the customer.
8. Respond in the same language as the customer.
`,
                    },
                ],
            },
        ],

        config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            temperature: 0.5,
            maxOutputTokens: 1000,
        },
    });

    const answer = response.text?.trim();

    if (!answer) {
        throw new Error("AI could not generate a response.");
    }

    return answer;
};
