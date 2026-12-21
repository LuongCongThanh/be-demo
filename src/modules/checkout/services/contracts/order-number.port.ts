/** Sinh Mã đơn (BR-ORD-03). Port để test thay được; mặc định `RandomOrderNumberGenerator`. */
export abstract class OrderNumberGenerator {
  abstract next(): string;
}
