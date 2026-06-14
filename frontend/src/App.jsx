import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { isLoggedIn } from './auth'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'
import JobsPage from './pages/JobsPage'
import PipelinePage from './pages/PipelinePage'
import ApplyPage from './pages/ApplyPage'
import CandidatePortal from './pages/CandidatePortal'

function Private({ children }) {
  return isLoggedIn() ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login"    element={<LoginPage />} />
        <Route path="/signup"   element={<SignupPage />} />
        <Route path="/apply/:jobId" element={<ApplyPage />} />
        <Route path="/status"   element={<CandidatePortal />} />

        <Route path="/" element={<Private><Navigate to="/jobs" replace /></Private>} />
        <Route path="/jobs" element={<Private><JobsPage /></Private>} />
        <Route path="/jobs/:jobId/pipeline" element={<Private><PipelinePage /></Private>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
