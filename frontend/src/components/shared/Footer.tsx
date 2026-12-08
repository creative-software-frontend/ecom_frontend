import type { ProductTheme } from "@/types/product"
import { APP_NAME } from "@/lib/appConfig"

const Footer = ({
  theme,
  classNames = "",
}: {
  theme?: ProductTheme
  classNames?: string
}) => {
  const textColor = theme?.textColor ?? "text-muted-foreground"
  const footerBackground = theme?.sectionBg ?? "bg-white"
  return (
    <footer
      className={`border-t border-white/5 px-4 py-8 print:hidden ${footerBackground} ${classNames} ${textColor}`}
    >
      <p className="text-center text-sm font-bold">
        © {APP_NAME} — সকল অধিকার সংরক্ষিত
      </p>
    </footer>
  )
}
export default Footer
