
import type { Request, Response } from "express";
import { generateAIResponse } from "./ai.service.js";

interface ChatMessage {
    role: "user" | "assistant";
    content: string;
}

export const chatWithAIController = async (
    req: Request,
    res: Response,
): Promise<void> => {
    try {

        console.log("AI CONTROLLER HIT");
        const { message, history } = req.body as {
            message?: string;
            history?: ChatMessage[];
        };

        // Validate message
        if (
            typeof message !== "string" ||
            !message.trim()
        ) {
            res.status(400).json({
                success: false,
                message: "Please enter a message.",
            });
            return;
        }

        if (message.trim().length > 2000) {
            res.status(400).json({
                success: false,
                message: "Message cannot exceed 2000 characters.",
            });
            return;
        }

        // Validate conversation history
        if (history !== undefined && !Array.isArray(history)) {
            res.status(400).json({
                success: false,
                message: "Invalid conversation history.",
            });
            return;
        }

        const validHistory: ChatMessage[] = (history ?? [])
            .filter(
                (item): item is ChatMessage =>
                    item !== null &&
                    typeof item === "object" &&
                    (item.role === "user" ||
                        item.role === "assistant") &&
                    typeof item.content === "string" &&
                    item.content.trim().length > 0 &&
                    item.content.length <= 4000,
            )
            .slice(-10);

        const answer = await generateAIResponse(
            message.trim(),
            validHistory,
        );

        res.status(200).json({
            success: true,
            message: "AI response generated successfully.",
            data: {
                reply: answer,
            },
        });
    } catch (error) {
        console.error("========== AI CHAT ERROR ==========");
        console.log("AI CONTROLLER CATCH HIT");
        console.error("AI ERROR:", error);

        if (error instanceof Error) {
            console.error("Error Name:", error.name);
            console.error("Error Message:", error.message);
            console.error("Error Stack:", error.stack);
        } else {
            console.error("Unknown Error:", error);
        }

        console.error("===================================");

        res.status(500).json({
            success: false,
            message: "Unable to generate AI response. Please try again later.",
        });
    }
};
