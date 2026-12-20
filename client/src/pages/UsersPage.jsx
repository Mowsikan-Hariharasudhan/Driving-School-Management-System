import { useEffect, useState } from 'react';
import { Users, UserPlus, Search, RotateCcw } from 'lucide-react';
import { api } from '../services/api';
import { TableSkeleton } from '../components/SkeletonLoader';
import Pagination from '../components/Pagination';

const INITIAL_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  role: 'EMPLOYEE',
  subRole: 'OFFICE',
  isActive: true,
  // Instructor fields
  employeeCode: '',
  gender: 'MALE',
  shift: 'FULL_DAY',
  shiftStartHour: 6,
  shiftEndHour: 20,
  hourlyRate: 250,
  canTeachCar: true,
  canTeachScooter: false,
};

export default function UsersPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  async function loadUsers() {
    try {
      const res = await api.get('/users');
      setUsers(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleRoleChange(role) {
    setForm((prev) => ({
      ...prev,
      role,
      subRole: role === 'EMPLOYEE' ? (prev.subRole || 'OFFICE') : '',
    }));
  }

  function handleReset() {
    setForm(INITIAL_FORM);
    setError('');
    setSuccessMsg('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role: form.role,
        subRole: form.role === 'EMPLOYEE' ? form.subRole : null,
        isActive: form.isActive,
        ...(form.role === 'EMPLOYEE' && form.subRole === 'INSTRUCTOR'
          ? {
              employeeCode: form.employeeCode.trim() || null,
              gender: form.gender,
              shift: form.shift,
              shiftStartHour: Number(form.shiftStartHour),
              shiftEndHour: Number(form.shiftEndHour),
              hourlyRate: Number(form.hourlyRate),
              canTeachCar: form.canTeachCar,
              canTeachScooter: form.canTeachScooter,
            }
          : {}),
      };
      const res = await api.post('/users', payload);
      const created = res.data;
      setSuccessMsg(
        `Created ${created.role}${created.subRole ? ` (${created.subRole})` : ''}: ${created.name} (${created.email})`
      );
      setForm(INITIAL_FORM);
      await loadUsers();
    } catch (err) {
      setError(err.message || 'Failed to create user.');
    } finally {
      setBusy(false);
    }
  }

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.phone.includes(q) ||
      (u.subRole || '').toLowerCase().includes(q)
    );
  });

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredUsers.length / pageSize)));
  const paginatedUsers = filteredUsers.slice((safePage - 1) * pageSize, safePage * pageSize);

  const isInstructor = form.role === 'EMPLOYEE' && form.subRole === 'INSTRUCTOR';

  if (loading && !error) return <TableSkeleton rows={6} cols={5} titleWidth={270} />;

  return (
    <div style={{ maxWidth: 980, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="control-bar" style={{ marginBottom: 0 }}>
        <div className="page-title-row">
          <Users size={20} color="#624461" />
          <h1 className="page-title">Other Users (Admin & Employees)</h1>
        </div>
        <div className="control-actions">
          <button type="button" className="btn" onClick={handleReset} disabled={busy}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error" style={{ marginBottom: 0 }}>{error}</div>}
      {successMsg && <div className="alert alert-success" style={{ marginBottom: 0 }}>{successMsg}</div>}

      {/* Create User Form */}
      <form onSubmit={handleSubmit} className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h2 style={{ fontSize: 14, fontWeight: 700, color: '#1f2937', paddingBottom: 8, borderBottom: '1px solid #f0f1f4' }}>
          Create Admin / Employee User
        </h2>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="user-name">Full Name *</label>
            <input
              id="user-name"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              required
              minLength={2}
              placeholder="e.g. Priya Kulkarni"
            />
          </div>

          <div className="field">
            <label htmlFor="user-email">Email *</label>
            <input
              id="user-email"
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              required
              placeholder="user@firstgear.in"
            />
          </div>

          <div className="field">
            <label htmlFor="user-phone">Phone Number *</label>
            <input
              id="user-phone"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
              required
              minLength={8}
              placeholder="10-digit mobile number"
            />
          </div>

          <div className="field">
            <label htmlFor="user-password">Password *</label>
            <input
              id="user-password"
              type="password"
              value={form.password}
              onChange={(e) => updateField('password', e.target.value)}
              required
              minLength={6}
              placeholder="Minimum 6 characters"
            />
          </div>

          <div className="field">
            <label htmlFor="user-role">User Category *</label>
            <select id="user-role" value={form.role} onChange={(e) => handleRoleChange(e.target.value)}>
              <option value="ADMIN">ADMIN</option>
              <option value="EMPLOYEE">EMPLOYEE</option>
            </select>
          </div>

          {form.role === 'EMPLOYEE' ? (
            <div className="field">
              <label htmlFor="user-subrole">Employee Sub-Category *</label>
              <select id="user-subrole" value={form.subRole} onChange={(e) => updateField('subRole', e.target.value)}>
                <option value="HR">HR</option>
                <option value="OFFICE">OFFICE</option>
                <option value="INSTRUCTOR">INSTRUCTOR</option>
              </select>
            </div>
          ) : (
            <div className="field">
              <label>Sub-Category</label>
              <input value="N/A (Top-level Admin)" readOnly disabled style={{ background: '#f4f5f7', color: '#6b7280' }} />
            </div>
          )}
        </div>

        {isInstructor && (
          <div style={{ paddingTop: 12, borderTop: '1px solid #f0f1f4' }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10 }}>
              Instructor Profile Details
            </h3>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="emp-code">Employee Code (Optional)</label>
                <input
                  id="emp-code"
                  value={form.employeeCode}
                  onChange={(e) => updateField('employeeCode', e.target.value)}
                  placeholder="Auto-generated if blank (e.g. INS/2026/0005)"
                />
              </div>

              <div className="field">
                <label htmlFor="emp-gender">Gender</label>
                <select id="emp-gender" value={form.gender} onChange={(e) => updateField('gender', e.target.value)}>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="emp-shift">Shift</label>
                <select id="emp-shift" value={form.shift} onChange={(e) => updateField('shift', e.target.value)}>
                  <option value="MORNING">MORNING</option>
                  <option value="EVENING">EVENING</option>
                  <option value="FULL_DAY">FULL_DAY</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="emp-rate">Hourly Rate (₹)</label>
                <input
                  id="emp-rate"
                  type="number"
                  min={0}
                  value={form.hourlyRate}
                  onChange={(e) => updateField('hourlyRate', e.target.value)}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={form.canTeachCar}
                  onChange={(e) => updateField('canTeachCar', e.target.checked)}
                />
                Can Teach Car
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={form.canTeachScooter}
                  onChange={(e) => updateField('canTeachScooter', e.target.checked)}
                />
                Can Teach Scooter
              </label>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid #f0f1f4' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => updateField('isActive', e.target.checked)}
            />
            Account Active
          </label>

          <button type="submit" className="btn btn-primary" disabled={busy}>
            <UserPlus size={14} />
            {busy ? 'Creating...' : 'Create User'}
          </button>
        </div>
      </form>

      {/* Users Directory */}
      <div className="card" style={{ padding: 18 }}>
        <div className="control-bar" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['ALL', 'ADMIN', 'EMPLOYEE', 'LEARNER'].map((r) => (
              <button
                key={r}
                type="button"
                className={`btn ${roleFilter === r ? 'btn-primary' : ''}`}
                onClick={() => setRoleFilter(r)}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="search-box">
            <Search size={14} color="#9ca3af" />
            <input
              placeholder="Search name, email, phone, sub-role..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Sub-Category</th>
                <th>Details</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: '#7c8594', padding: 18 }}>
                    No users found.
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600 }}>{u.name}</td>
                    <td>{u.email}</td>
                    <td>{u.phone}</td>
                    <td><span className="badge badge-purple">{u.role}</span></td>
                    <td>{u.subRole ? <span className="badge badge-blue">{u.subRole}</span> : '—'}</td>
                    <td style={{ fontSize: 12, color: '#4b5563' }}>
                      {u.instructorProfile
                        ? `${u.instructorProfile.employeeCode} · ${u.instructorProfile.shift}`
                        : u.learnerProfile
                          ? `${u.learnerProfile.learnerCode}${u.learnerProfile.classOfVehicles?.length ? ` · ${u.learnerProfile.classOfVehicles.join(', ')}` : ''}`
                          : '—'}
                    </td>
                    <td>
                      <span className={`badge ${u.isActive ? 'badge-green' : 'badge-red'}`}>
                        {u.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          totalItems={filteredUsers.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>
    </div>
  );
}
