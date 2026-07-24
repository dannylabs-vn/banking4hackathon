import vietcombankHome from "./banks/vietcombank-home.json";
import techcombankHome from "./banks/techcombank-home.json";
import vpbankHome from "./banks/vpbank-home.json";
import { parseLoanProduct, type LoanProduct } from "./schema";

const products: LoanProduct[] = [
  parseLoanProduct(vietcombankHome),
  parseLoanProduct(techcombankHome),
  parseLoanProduct(vpbankHome),
];

/** Trả toàn bộ sản phẩm đã validate tại load-time. */
export function getAllProducts(): LoanProduct[] {
  return products;
}

/** Tìm một sản phẩm theo productId, trả null nếu không tồn tại. */
export function getProduct(productId: string): LoanProduct | null {
  return products.find((product) => product.productId === productId) ?? null;
}
