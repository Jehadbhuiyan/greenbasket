
import type { ObjectId } from "mongodb";

export interface GeneralSettings {
    websiteName: string;
    tagline: string;
    currency: string;
    logoUrl: string;
}

export interface ContactSettings {
    email: string;
    phone: string;
    address: string;
}

export interface DeliverySettings {
    insideDhakaDeliveryCharge: number;
    outsideDhakaDeliveryCharge: number;
    freeDeliveryMinimum: number;
}

export interface GlobalSettings {
    _id?: ObjectId;
    general: GeneralSettings;
    contact: ContactSettings;
    delivery: DeliverySettings;
    createdAt: Date;
    updatedAt: Date;
}
