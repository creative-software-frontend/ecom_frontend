import { useCompanyInfo } from "@/hooks/useCompanyInfo"

export function Footer() {
  const { data: companyInfo } = useCompanyInfo()
  const copyright =
    companyInfo.copyrightText ||
    `© ${new Date().getFullYear()} ${companyInfo.companyName} Store Admin`

  return (
    <footer className="border-t border-(--border-light) bg-white px-6 py-3 text-xs text-(--text-muted) print:hidden">
      {copyright}
    </footer>
  )
}

export default Footer
