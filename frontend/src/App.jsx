import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { isLoggedIn } from './auth'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'
import JobsPage from './pages/JobsPage'
import PipelinePage from './pages/PipelinePage'
import ShortlistPage from './pages/ShortlistPage'
import ApplyPage from './pages/ApplyPage'
import CandidatePortal from './pages/CandidatePortal'
import AvailabilityPage from './pages/AvailabilityPage'
import SlotPickerPage from './pages/SlotPickerPage'
import NpsPage from './pages/NpsPage'
import InsightsPage from './pages/InsightsPage'
import FairnessPage from './pages/FairnessPage'
import { Toaster } from './components/Toast'
import ErrorBoundary from './components/ErrorBoundary'

function Private({ children }) {
  return isLoggedIn() ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster />
      <ErrorBoundary>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/apply/:jobId" element={<ApplyPage />} />
          <Route path="/apply/:jobId/slots/:candidateId" element={<SlotPickerPage />} />
          <Route path="/status" element={<CandidatePortal />} />
          <Route path="/nps/:candidateId" element={<NpsPage />} />

          {/* Manager routes (auth required) */}
          <Route
            path="/"
            element={
              <Private>
                <Navigate to="/jobs" replace />
              </Private>
            }
          />
          <Route
            path="/jobs"
            element={
              <Private>
                <JobsPage />
              </Private>
            }
          />
          <Route
            path="/fairness"
            element={
              <Private>
                <FairnessPage />
              </Private>
            }
          />
          <Route
            path="/jobs/:jobId/pipeline"
            element={
              <Private>
                <PipelinePage />
              </Private>
            }
          />
          <Route
            path="/jobs/:jobId/shortlist"
            element={
              <Private>
                <ShortlistPage />
              </Private>
            }
          />
          <Route
            path="/jobs/:jobId/availability"
            element={
              <Private>
                <AvailabilityPage />
              </Private>
            }
          />
          <Route
            path="/jobs/:jobId/insights"
            element={
              <Private>
                <InsightsPage />
              </Private>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  )
}
