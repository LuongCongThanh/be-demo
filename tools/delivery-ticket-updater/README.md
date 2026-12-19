# Delivery ticket skill updater

Rust CLI tự động cập nhật global `/delivering-tickets` từ branch `main` của
`https://github.com/LuongCongThanh/delivery-ticket`, rồi cập nhật overlay
`/delivering-tickets-be-demo` khi base skill đổi `version`.

## Chạy

Từ root của repository `be-demo`:

```bash
cargo run --manifest-path tools/delivery-ticket-updater/Cargo.toml
```

Command này apply update trực tiếp.

Chỉ kiểm tra có commit mới mà không ghi file:

```bash
cargo run --manifest-path tools/delivery-ticket-updater/Cargo.toml -- --check
```

Nếu terminal báo `cargo: command not found`, mở terminal mới hoặc tải Cargo
environment vào shell hiện tại:

```bash
source "$HOME/.cargo/env"
```

Zsh có thể load cấu hình này bằng:

```bash
source ~/.zshrc
```

## Hành vi

- Lấy `HEAD` mới nhất từ remote `main`.
- Nếu local base skill đã ở cùng commit, exit với `UP TO DATE`.
- Nếu base skill hoặc project overlay có dirty changes, từ chối update.
- Khi base `version` thay đổi, bump overlay patch version, cập nhật changelog,
  sync mirror và chạy `npm run agents:check`.
- Khi chỉ commit thay đổi mà base `version` giữ nguyên, không bump overlay.
