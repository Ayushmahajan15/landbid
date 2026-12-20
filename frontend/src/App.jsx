import { BrowserRouter, Route, Routes } from 'react-router-dom'

import { AuthProvider } from './auth/AuthProvider.jsx'
import { RequireRole } from './auth/RequireRole.jsx'
import { Layout } from './components/Layout.jsx'
import { AdminReviewPage } from './pages/AdminReviewPage.jsx'
import { AuctionPage } from './pages/AuctionPage.jsx'
import { AuctionsPage } from './pages/AuctionsPage.jsx'
import { HomePage } from './pages/HomePage.jsx'
import { LoginPage } from './pages/LoginPage.jsx'
import { MyListingsPage } from './pages/MyListingsPage.jsx'
import { NewListingPage } from './pages/NewListingPage.jsx'
import { NotFoundPage } from './pages/NotFoundPage.jsx'
import { RegisterPage } from './pages/RegisterPage.jsx'
import { StartAuctionPage } from './pages/StartAuctionPage.jsx'

const sellerOnly = (page) => <RequireRole roles={['seller']}>{page}</RequireRole>
const adminOnly = (page) => <RequireRole roles={['admin']}>{page}</RequireRole>

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/auctions" element={<AuctionsPage />} />
            <Route path="/auctions/:id" element={<AuctionPage />} />
            <Route path="/sell" element={sellerOnly(<MyListingsPage />)} />
            <Route path="/sell/new" element={sellerOnly(<NewListingPage />)} />
            <Route path="/sell/:propertyId/auction" element={sellerOnly(<StartAuctionPage />)} />
            <Route path="/admin" element={adminOnly(<AdminReviewPage />)} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
