import { getDatabase } from "@/infrastructure/database";
import { seedBanners } from "./banners";
import { seedCartItems } from "./cart";
import { seedLayoutBricks, seedLayoutHeader, seedLayoutHeroCategories } from "./layouts";
import { seedOrderEvents, seedOrderItems, seedOrderReviews, seedOrders } from "./orders";
import {
  seedProductCategories,
  seedProductLabelRelations,
  seedProductLabels,
  seedProductReviews,
  seedProducts,
  seedProductSkus,
} from "./products";
import { seedFavoriteProducts, seedShippingAddresses, seedUsers } from "./users";
import { seedVideos } from "./videos";

export async function GET() {
  if (process.env.NODE_ENV !== "development") return new Response(null, { status: 404 });
  try {
    const [tables] = await getDatabase().execute("SHOW TABLES FROM mishop LIKE 'admin_readers'");
    if (Array.isArray(tables) && tables.length > 0) {
      return new Response("已配置管理后台，请使用独立的空开发库初始化数据", { status: 409 });
    }
    await seedDatabase();
    return Response.json({ message: "Database seeded successfully" });
  } catch (error) {
    console.error(error);
    return Response.json(error, { status: 500 });
  }
}

function seedDatabase() {
  return Promise.all([
    seedProducts(),
    seedProductSkus(),
    seedProductLabels(),
    seedProductCategories(),
    seedProductLabelRelations(),
    seedProductReviews(),
    seedCartItems(),
    seedOrders(),
    seedOrderItems(),
    seedOrderEvents(),
    seedOrderReviews(),
    seedBanners(),
    seedVideos(),
    seedUsers(),
    seedShippingAddresses(),
    seedFavoriteProducts(),
    seedLayoutHeader(),
    seedLayoutHeroCategories(),
    seedLayoutBricks(),
  ]);
}
