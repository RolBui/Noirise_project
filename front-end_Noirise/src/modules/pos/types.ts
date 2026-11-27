import type { PosMenuItem } from "./api";

export interface ProductItem {
  id: string;
  name: string;
  price: number; // in VND
  category: string;
  category_id?: string | null;
  menu_type?: string | null;
  menu_type_id?: string | null;
  description?: string;
  image_url?: string | null;
  station_id?: string | null;
  station_name?: string | null;
  prep_time_minutes?: number;
}

export function mapBackendMenuItem(item: PosMenuItem): ProductItem {
  return {
    id: item.id,
    name: item.name,
    category: item.category || "Món chính",
    category_id: item.category_id,
    price: item.selling_price,
    image_url: item.image_url,
    station_id: item.station_id,
    station_name: item.station_name,
    prep_time_minutes: item.prep_time_minutes,
  };
}
