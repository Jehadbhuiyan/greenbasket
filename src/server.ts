
import app from "./app.js";
import { connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";

import {
    releaseExpiredOrderReservations,
} from "./modules/order/order.service.js";

const RESERVATION_CHECK_INTERVAL = 60 * 1000;

const startReservationScheduler = () => {
    console.log("Reservation scheduler started.");

    const runScheduler = async () => {
        try {
            const releasedCount =
                await releaseExpiredOrderReservations();

            if (releasedCount > 0) {
                console.log(
                    `${releasedCount} expired order reservation(s) released.`,
                );
            }
        } catch (error) {
            console.error(
                "Reservation scheduler failed:",
                error,
            );
        }
    };

    // Check immediately after server startup.
    void runScheduler();

    // Check every minute.
    setInterval(() => {
        void runScheduler();
    }, RESERVATION_CHECK_INTERVAL);
};

const startServer = async () => {
    try {
        await connectDatabase();

        app.listen(env.PORT, () => {
            console.log(
                `GreenBasket server running on http://localhost:${env.PORT}`,
            );

            startReservationScheduler();
        });
    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
};

startServer();
