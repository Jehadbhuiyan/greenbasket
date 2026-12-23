
import { getDatabase } from "../../config/database.js";

import type { GlobalSettings } from "./settings.interface.js";
import type { UpdateSettingsInput } from "./settings.validation.js";

const DEFAULT_SETTINGS: Omit<GlobalSettings, "_id"> = {
    general: {
        websiteName: "GreenBasket",
        tagline: "Fresh groceries delivered to your door",
        currency: "BDT",
        logoUrl: "",
    },

    contact: {
        email: "support@greenbasket.com",
        phone: "+880 1700-000000",
        address: "Bangladesh",
    },

    delivery: {
        insideDhakaDeliveryCharge: 60,
        outsideDhakaDeliveryCharge: 120,
        freeDeliveryMinimum: 1000,
    },

    createdAt: new Date(),
    updatedAt: new Date(),
};

// Get Global Settings
export const getSettings = async (): Promise<GlobalSettings> => {
    const database = getDatabase();

    const settingsCollection =
        database.collection<GlobalSettings>("settings");

    let settings = await settingsCollection.findOne({});

    // Create default settings on first request
    if (!settings) {
        await settingsCollection.insertOne(DEFAULT_SETTINGS);

        settings = await settingsCollection.findOne({});
    }

    if (!settings) {
        throw new Error("Failed to initialize global settings");
    }

    // Migrate old delivery settings
    const delivery = settings.delivery as unknown as {
        insideDhakaDeliveryCharge?: number;
        outsideDhakaDeliveryCharge?: number;
        deliveryCharge?: number;
        freeDeliveryMinimum?: number;
    };

    const needsMigration =
        typeof delivery.insideDhakaDeliveryCharge !== "number" ||
        typeof delivery.outsideDhakaDeliveryCharge !== "number";

    if (needsMigration) {
        const migratedDelivery = {
            insideDhakaDeliveryCharge:
                delivery.insideDhakaDeliveryCharge ??
                delivery.deliveryCharge ??
                60,

            outsideDhakaDeliveryCharge:
                delivery.outsideDhakaDeliveryCharge ?? 120,

            freeDeliveryMinimum:
                delivery.freeDeliveryMinimum ?? 1000,
        };

        await settingsCollection.updateOne(
            { _id: settings._id },
            {
                $set: {
                    delivery: migratedDelivery,
                    updatedAt: new Date(),
                },
            },
        );

        settings = await settingsCollection.findOne({
            _id: settings._id,
        });

        if (!settings) {
            throw new Error("Failed to migrate delivery settings");
        }
    }

    return settings;
};

// Update Global Settings
export const updateSettings = async (
    payload: UpdateSettingsInput,
): Promise<GlobalSettings> => {
    const database = getDatabase();

    const settingsCollection =
        database.collection<GlobalSettings>("settings");

    // Ensure settings exist and migration is completed
    const currentSettings = await getSettings();

    if (!currentSettings._id) {
        throw new Error("Settings ID not found");
    }

    const updateData: Partial<GlobalSettings> = {
        updatedAt: new Date(),
    };

    if (payload.general !== undefined) {
        updateData.general = payload.general;
    }

    if (payload.contact !== undefined) {
        updateData.contact = payload.contact;
    }

    if (payload.delivery !== undefined) {
        updateData.delivery = payload.delivery;
    }

    await settingsCollection.updateOne(
        { _id: currentSettings._id },
        {
            $set: updateData,
        },
    );

    const updatedSettings = await settingsCollection.findOne({
        _id: currentSettings._id,
    });

    if (!updatedSettings) {
        throw new Error("Failed to update settings");
    }

    return updatedSettings;
};
