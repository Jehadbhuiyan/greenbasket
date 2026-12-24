
import { ObjectId } from "mongodb";

export interface ProductQueryParams {
    page?: string | number | undefined;
    limit?: string | number | undefined;
    search?: string | undefined;
    category?: string | undefined;
    sort?: string | undefined;
    minPrice?: string | number | undefined;
    maxPrice?: string | number | undefined;

    // Random sorting and discount filtering
    shuffleSeed?: string | number;
    discountOnly?: string;
}

export const buildProductFilter = (params: ProductQueryParams) => {
    const filter: Record<string, any> = {
        status: "ACTIVE",
    };

    if (params.search?.trim()) {
        filter.name = {
            $regex: params.search.trim(),
            $options: "i",
        };
    }

    if (params.category?.trim()) {
        const categoryId = params.category.trim();

        if (ObjectId.isValid(categoryId)) {
            filter.categoryId = new ObjectId(categoryId);
        } else {
            filter.categoryId = null;
        }
    }

    const minPrice = Number(params.minPrice);
    const maxPrice = Number(params.maxPrice);

    if (
        params.minPrice !== undefined &&
        params.minPrice !== "" &&
        Number.isFinite(minPrice) &&
        minPrice >= 0
    ) {
        filter.price = {
            ...filter.price,
            $gte: minPrice,
        };
    }

    if (
        params.maxPrice !== undefined &&
        params.maxPrice !== "" &&
        Number.isFinite(maxPrice) &&
        maxPrice >= 0
    ) {
        filter.price = {
            ...filter.price,
            $lte: maxPrice,
        };
    }

    return filter;
};

export const getProductSort = (sort?: string) => {
    switch (sort) {
        case "price-low":
            return { price: 1 };

        case "price-high":
            return { price: -1 };

        case "name":
            return { name: 1 };

        case "random":
            return { _id: 1 };

        case "newest":
        default:
            return { createdAt: -1 };
    }
};

export const getPagination = (
    page?: string | number,
    limit?: string | number,
) => {
    const parsedPage = Number(page);
    const parsedLimit = Number(limit);

    const currentPage =
        Number.isFinite(parsedPage) && parsedPage >= 1
            ? Math.floor(parsedPage)
            : 1;

    const currentLimit =
        Number.isFinite(parsedLimit) && parsedLimit >= 1
            ? Math.min(Math.floor(parsedLimit), 100)
            : 12;

    return {
        page: currentPage,
        limit: currentLimit,
        skip: (currentPage - 1) * currentLimit,
    };
};
