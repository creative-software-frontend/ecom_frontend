import { APP_NAME } from "@/lib/appConfig"

export function Footer() {
  return (
    <footer className="border-t border-(--border-light) bg-white px-6 py-3 text-xs text-(--text-muted)">
      © {new Date().getFullYear()} {APP_NAME} Store Admin
    </footer>
  )
}

export default Footer
