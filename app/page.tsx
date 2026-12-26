import { Header } from "@/frontend/components/landing/header"
import { LandingPage } from "@/frontend/components/landing/landing-page"
import { Footer } from "@/frontend/components/landing/footer"

export default function Home() {
  return (
    <div className="bg-background text-foreground min-h-screen">
      <Header />
      <LandingPage />
      <Footer />
    </div>
  )
}
