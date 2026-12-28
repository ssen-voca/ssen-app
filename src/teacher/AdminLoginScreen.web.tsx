import AdminLoginContent from './AdminLoginForm';

export default function AdminLoginScreen() {
  return <div className="admin-login-page">
    <style>{`
      .admin-login-page{height:100dvh;overflow:auto;display:flex;align-items:center;justify-content:center;padding:32px 20px;background:#f7f6f9}
      .admin-login-card{width:100%;max-width:440px;border:1px solid #e7e3ec;border-radius:24px;overflow:hidden;background:#f5f2eb;box-shadow:0 18px 60px #27243a0a}
      .admin-login-card>div{padding:0 20px 26px}
      @media(max-height:760px){.admin-login-page{align-items:flex-start}}
      @media(max-width:500px){.admin-login-page{padding:18px 12px}.admin-login-card>div{padding:0 8px 16px}}
    `}</style>
    <div className="admin-login-card"><AdminLoginContent /></div>
  </div>;
}
