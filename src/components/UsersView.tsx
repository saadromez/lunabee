import React, { useState, useEffect } from 'react';
import { User, Shield, Key, Trash2, Eye, EyeOff } from 'lucide-react';

export default function UsersView({ currentUser }: any) {
  const [users, setUsers] = useState<any[]>([]);
  const [newUser, setNewUser] = useState({ id: 0, username: '', pin: '', role: 'Cashier', permissions: ['POS'] });
  const [editMode, setEditMode] = useState(false);
  const [showPin, setShowPin] = useState(false);

  useEffect(() => { loadUsers(); }, []);

  const loadUsers = async () => {
    // @ts-ignore
    setUsers(await window.ipcRenderer.invoke('get-users') || []);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.username || !newUser.pin) return;
    if (editMode) {
      // @ts-ignore
      await window.ipcRenderer.invoke('update-user', newUser);
    } else {
      // @ts-ignore
      await window.ipcRenderer.invoke('add-user', newUser);
    }
    setNewUser({ id: 0, username: '', pin: '', role: 'Cashier', permissions: ['POS'] });
    setEditMode(false);
    loadUsers();
  };

  const handleEdit = (u: any) => {
    setNewUser({ id: u.id, username: u.username, pin: u.pin, role: u.role, permissions: typeof u.permissions === 'string' ? JSON.parse(u.permissions) : u.permissions });
    setEditMode(true);
  };

  const handleDelete = async (id: number) => {
    if (confirm('Delete this user?')) {
      // @ts-ignore
      await window.ipcRenderer.invoke('delete-user', id);
      loadUsers();
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <h2 className="text-2xl font-black text-brand-dark mb-6">User Accounts</h2>
      
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 mb-8">
        <h3 className="font-bold text-lg mb-4 flex items-center"><User className="mr-2" /> {editMode ? 'Edit User Credentials' : 'Add New Login User'}</h3>
        <form onSubmit={handleAdd} className="flex flex-col gap-4">
          <div className="flex gap-4 items-end">
            <div className="flex-1">
              <label className="block text-xs font-bold text-gray-500 mb-1">Username</label>
              <input type="text" className="w-full border rounded-xl px-4 py-2 outline-none font-medium" value={newUser.username} onChange={e=>setNewUser({...newUser, username: e.target.value})} required />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-bold text-gray-500 mb-1">Password / PIN</label>
              <div className="relative">
                <input 
                  type={showPin ? "text" : "password"} 
                  placeholder="Enter password or PIN"
                  className="w-full border rounded-xl pl-4 pr-10 py-2 outline-none font-medium" 
                  value={newUser.pin} 
                  onChange={e=>setNewUser({...newUser, pin: e.target.value})} 
                  required 
                />
                <button 
                  type="button" 
                  onClick={() => setShowPin(!showPin)} 
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPin ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <div className="flex-1">
              <label className="block text-xs font-bold text-gray-500 mb-1">Role</label>
              <select className="w-full border rounded-xl px-4 py-2 outline-none font-medium" value={newUser.role} onChange={e=>setNewUser({...newUser, role: e.target.value})}>
                <option value="Admin">Admin</option>
                <option value="Manager">Manager</option>
                <option value="Cashier">Cashier</option>
              </select>
            </div>
            <button type="submit" className="bg-brand-primary text-white font-bold py-2 px-6 rounded-xl hover:bg-brand-secondary shrink-0">{editMode ? 'Update User' : 'Add User'}</button>
            {editMode && <button type="button" onClick={() => { setEditMode(false); setNewUser({ id: 0, username: '', pin: '', role: 'Cashier', permissions: ['POS'] }); }} className="bg-gray-200 text-gray-700 font-bold py-2 px-6 rounded-xl hover:bg-gray-300 shrink-0">Cancel</button>}
          </div>

          <div className="mt-2">
            <label className="block text-xs font-bold text-gray-500 mb-2">Assign Permissions</label>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {['POS', 'Inventory', 'Reports', 'Settings', 'Users', 'Staff', 'Refunds', 'Delete Invoice', 'Give Discount'].map(perm => (
                <label key={perm} className="flex items-center space-x-2 cursor-pointer bg-gray-50 p-2 rounded-lg border border-gray-100 hover:bg-gray-100">
                  <input type="checkbox" className="w-4 h-4 text-brand-primary rounded" 
                    checked={newUser.role === 'Admin' || newUser.permissions.includes(perm)} 
                    disabled={newUser.role === 'Admin'}
                    onChange={e => {
                      if (e.target.checked) {
                        setNewUser({...newUser, permissions: [...newUser.permissions, perm]});
                      } else {
                        setNewUser({...newUser, permissions: newUser.permissions.filter((p: string) => p !== perm)});
                      }
                    }} 
                  />
                  <span className="text-sm font-bold text-gray-700">{perm}</span>
                </label>
              ))}
            </div>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-50 text-gray-500 text-sm font-bold border-b border-gray-200">
            <tr>
              <th className="px-6 py-4">Username</th>
              <th className="px-6 py-4">Role</th>
              <th className="px-6 py-4">Permissions</th>
              <th className="px-6 py-4">PIN</th>
              <th className="px-6 py-4 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-sm">
            {users.map(u => {
              const perms = typeof u.permissions === 'string' ? JSON.parse(u.permissions) : (u.permissions || []);
              return (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 font-bold">{u.username}</td>
                <td className="px-6 py-4"><span className="bg-brand-primary/10 text-brand-primary px-3 py-1 rounded-full text-xs font-bold">{u.role}</span></td>
                <td className="px-6 py-4">
                  <div className="flex flex-wrap gap-1">
                    {u.role === 'Admin' ? <span className="text-xs text-gray-500 font-medium">All Permissions</span> : perms.map((p:string) => (
                      <span key={p} className="bg-gray-100 text-gray-600 px-2 py-0.5 rounded text-[10px] font-bold">{p}</span>
                    ))}
                  </div>
                </td>
                <td className="px-6 py-4 font-mono text-gray-500">****</td>
                <td className="px-6 py-4 text-center flex justify-center gap-2">
                  <button onClick={() => handleEdit(u)} className="px-3 py-1 bg-gray-100 text-gray-700 font-bold rounded-lg hover:bg-gray-200 text-xs">Edit</button>
                  {u.username !== 'Admin' && (
                    <button onClick={() => handleDelete(u.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                  )}
                </td>
              </tr>
            );
          })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
