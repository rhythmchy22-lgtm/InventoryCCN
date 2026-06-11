import { prisma } from './src/lib/prisma';
import type { 
  InventoryItem, StockActivity, NotificationAlert, User, ItemCategory,
  AttendanceRecord, AttendanceSettings, QRToken, Tenant, RentPayment,
  Role, AuditLogEntry, SalaryPayment 
} from './src/types';

// ===== CONSTANTS =====
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1000;
const MIN_QUANTITY = 0;

// ===== LOGGER SERVICE =====
class DatabaseLogger {
  info(msg: string, data?: any) {
    console.log(`[DB] ${msg}`, data || '');
  }

  error(msg: string, error?: any) {
    const errorMsg = error?.message || String(error) || 'Unknown error';
    console.error(`[DB ERROR] ${msg}`, errorMsg);
  }

  warn(msg: string, data?: any) {
    console.warn(`[DB WARN] ${msg}`, data || '');
  }
}

/**
 * Enhanced Database class with improved error handling, validation, and performance
 */
class Database {
  private initPromise: Promise<void> | null = null;
  private isPostgres: boolean;
  private logger = new DatabaseLogger();

  constructor() {
    this.isPostgres = (process.env.DATABASE_URL?.startsWith('postgres') || 
                       process.env.DATABASE_URL?.startsWith('postgresql')) || false;
  }

  /**
   * Reload database initialization
   */
  public async reload() {
    this.initPromise = null;
    await this.init();
  }

  /**
   * Initialize database with seed data if empty
   */
  public init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    
    this.initPromise = (async () => {
      try {
        const userCount = await prisma.user.count();
        if (userCount === 0) {
          await this.seedData();
          this.logger.info('Database initialized with seed data');
        } else {
          this.logger.info(`Database loaded with ${userCount} user profiles`);
        }
      } catch (err: any) {
        this.logger.error('Database initialization failed', err);
        this.initPromise = null;
        throw new Error(`Database init failed: ${err.message}`);
      }
    })();
    
    return this.initPromise;
  }

  /**
   * Close database connection
   */
  public async close() {
    try {
      await prisma.$disconnect();
      this.logger.info('Database connection closed');
    } catch (err: any) {
      this.logger.error('Error closing database connection', err);
    }
  }

  /**
   * Generate unique ID with prefix
   */
  private generateId(prefix: string): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  }

  /**
   * Get current timestamp in ISO format
   */
  private getCurrentTimestamp(): string {
    return new Date().toISOString();
  }

  /**
   * Validate string is not empty
   */
  private validateString(value: any, fieldName: string): string {
    if (!value || typeof value !== 'string' || !value.trim()) {
      throw new Error(`${fieldName} is required and cannot be empty`);
    }
    return value.trim();
  }

  /**
   * Validate positive number
   */
  private validatePositiveNumber(value: any, fieldName: string): number {
    const num = Number(value);
    if (isNaN(num) || num < 0) {
      throw new Error(`${fieldName} must be a non-negative number`);
    }
    return num;
  }

  /**
   * Sanitize pagination parameters
   */
  private sanitizePagination(limit?: number, offset?: number) {
    const take = limit ? Math.min(Math.max(limit, 1), MAX_LIMIT) : DEFAULT_LIMIT;
    const skip = offset ? Math.max(offset, 0) : 0;
    return { take, skip };
  }

  /**
   * Safe JSON parse with error handling
   */
  private safeJsonParse(json: string, fallback: any = null): any {
    try {
      return JSON.parse(json);
    } catch (err) {
      this.logger.warn('JSON parse error', err);
      return fallback;
    }
  }

  // ===== MAPPERS =====

  private mapUserRow(u: any): User | null {
    if (!u) return null;
    return {
      id: u.id,
      username: u.username,
      name: u.name,
      email: u.email || undefined,
      phoneNumber: u.phone_number || undefined,
      role: u.roleName || u.role,
      status: u.status as 'Active' | 'Deactivated',
      customPermissions: u.custom_permissions ? this.safeJsonParse(u.custom_permissions) : undefined,
      createdAt: u.created_at,
      baseSalary: u.base_salary !== undefined ? Number(u.base_salary) : undefined,
      registeredDeviceId: u.registered_device_id || undefined,
      registeredDeviceName: u.registered_device_name || undefined,
      registeredDeviceDate: u.registered_device_date || undefined,
      lastAttendanceDeviceName: u.last_attendance_device_name || undefined,
      lastAttendanceDeviceId: u.last_attendance_id || undefined
    };
  }

  private mapRoleRow(r: any): Role | null {
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      description: r.description || '',
      permissions: typeof r.permissions === 'string' ? this.safeJsonParse(r.permissions) : r.permissions,
      isSystem: Boolean(r.is_system)
    };
  }

  private mapAuditLog(l: any): AuditLogEntry | null {
    if (!l) return null;
    return {
      id: l.id,
      username: l.username,
      userFullName: l.user_full_name,
      action: l.action,
      timestamp: l.timestamp,
      ipAddress: l.ip_address
    };
  }

  private mapItem(i: any): InventoryItem | null {
    if (!i) return null;
    return {
      id: i.id,
      name: i.name,
      category: i.category as ItemCategory,
      sku: i.sku || undefined,
      quantity: Number(i.quantity),
      minStockLevel: i.min_stock_level !== undefined ? Number(i.min_stock_level) : 0,
      description: i.description || '',
      lastUpdatedBy: i.last_updated_by || '',
      updatedAt: i.updated_at
    };
  }

  private mapActivity(a: any): StockActivity | null {
    if (!a) return null;
    return {
      id: a.id,
      itemId: a.item_id,
      itemName: a.item_name || '',
      category: a.category as ItemCategory,
      type: a.type as 'IN' | 'OUT',
      quantity: Number(a.quantity),
      beforeQuantity: Number(a.before_quantity),
      afterQuantity: Number(a.after_quantity),
      username: a.username,
      userFullName: a.user_full_name,
      remarks: a.remarks || '',
      timestamp: a.timestamp
    };
  }

  private mapNotification(n: any): NotificationAlert | null {
    if (!n) return null;
    return {
      id: n.id,
      type: n.type as 'LOW_STOCK' | 'ACTIVITY' | 'SYSTEM',
      title: n.title,
      message: n.message,
      itemId: n.item_id || undefined,
      timestamp: n.timestamp,
      isRead: Boolean(n.is_read)
    };
  }

  private mapAttendance(att: any): AttendanceRecord | null {
    if (!att) return null;
    return {
      id: att.id,
      user_id: att.user_id,
      username: att.username,
      name: att.name,
      attendance_date: att.attendance_date,
      attendance_session: att.attendance_session as 'Morning' | 'Day',
      status: att.status as 'Present' | 'Absent' | 'Late' | 'Leave',
      attendance_time: att.attendance_time,
      latitude: Number(att.latitude || 0),
      longitude: Number(att.longitude || 0),
      address: att.address || '',
      device_info: att.device_info || '',
      browser_info: att.browser_info || '',
      created_at: att.created_at,
      updated_at: att.updated_at
    };
  }

  private mapAttendanceSettings(s: any): AttendanceSettings | null {
    if (!s) return null;
    return {
      id: s.id,
      office_latitude: Number(s.office_latitude),
      office_longitude: Number(s.office_longitude),
      allowed_radius: Number(s.allowed_radius),
      created_at: s.created_at,
      updated_at: s.updated_at
    };
  }

  private mapQRToken(qr: any): QRToken | null {
    if (!qr) return null;
    return {
      date: qr.date,
      slot: qr.slot as 'Morning' | 'Day',
      token: qr.token,
      generatedAt: qr.generated_at
    };
  }

  private mapTenant(t: any): Tenant | null {
    if (!t) return null;
    return {
      id: t.id,
      full_name: t.full_name,
      nid_number: t.nid_number || '',
      contact_number: t.contact_number || '',
      permanent_address: t.permanent_address || '',
      building_name: t.building_name || '',
      flat_number: t.flat_number || '',
      monthly_rent: Number(t.monthly_rent),
      security_deposit: t.security_deposit ? Number(t.security_deposit) : undefined,
      joined_month: t.joined_month,
      status: t.status as 'Active' | 'Inactive',
      created_at: t.created_at,
      updated_at: t.updated_at
    };
  }

  private mapRentPayment(p: any): RentPayment | null {
    if (!p) return null;
    return {
      id: p.id,
      tenant_id: p.tenant_id,
      payment_month: p.payment_month,
      rent_amount: Number(p.rent_amount),
      paid_amount: Number(p.paid_amount),
      due_amount: Number(p.due_amount),
      payment_date: p.payment_date,
      notes: p.notes || undefined,
      status: p.status as 'Paid' | 'Partial' | 'Unpaid',
      created_at: p.created_at,
      updated_at: p.updated_at
    };
  }

  private mapSalaryPayment(p: any): SalaryPayment | null {
    if (!p) return null;
    return {
      id: p.id,
      userId: p.user_id,
      username: p.username,
      name: p.name,
      month: p.month,
      year: p.year,
      baseSalary: Number(p.base_salary),
      deductions: Number(p.deductions),
      finalPayableSalary: Number(p.final_payable_salary),
      status: p.status as 'Paid' | 'Pending',
      paidAt: p.paid_at,
      paidBy: p.paid_by || '',
      transactionId: p.transaction_id || ''
    };
  }

  // ===== TRANSACTION HELPERS =====

  /**
   * Calculate new stock quantity based on transaction type
   */
  private calculateNewQuantity(current: number, type: 'IN' | 'OUT', quantity: number): number {
    if (type === 'IN') {
      return current + quantity;
    } else {
      if (current < quantity) {
        throw new Error(`Insufficient stock. Current: ${current}, Requested: ${quantity}`);
      }
      return current - quantity;
    }
  }

  /**
   * Execute stock adjustment within a transaction
   */
  private async executeStockAdjustmentTransaction(
    id: string,
    change: { type: 'IN' | 'OUT'; quantity: number },
    username: string
  ) {
    return prisma.$transaction(async (tx) => {
      // Apply row-level lock for PostgreSQL
      if (this.isPostgres) {
        await tx.$executeRaw`SELECT id FROM inventory_items WHERE id = ${id} FOR UPDATE`;
      }
      
      const item = await tx.inventoryItem.findUnique({ where: { id } });
      if (!item) throw new Error('Item not found');

      const beforeQty = item.quantity;
      const afterQty = this.calculateNewQuantity(beforeQty, change.type, change.quantity);
      const ts = this.getCurrentTimestamp();

      const updated = await tx.inventoryItem.update({
        where: { id },
        data: { 
          quantity: afterQty,
          last_updated_by: username.trim(),
          updated_at: ts
        }
      });

      return { beforeQty, afterQty, updated, ts };
    });
  }

  // ===== USERS API =====

  public async getUsers(limit?: number, offset?: number) {
    await this.init();
    const { take, skip } = this.sanitizePagination(limit, offset);
    
    try {
      const rows = await prisma.user.findMany({
        take,
        skip,
        orderBy: { created_at: 'desc' }
      });
      return rows.map(r => this.mapUserRow(r)!).filter(Boolean);
    } catch (err: any) {
      this.logger.error('Failed to fetch users', err);
      throw new Error('Unable to fetch users from database');
    }
  }

  public async findUserByUsername(username: string) {
    if (!username?.trim()) return undefined;
    
    await this.init();
    try {
      const row = await prisma.user.findFirst({
        where: { username: username.trim() }
      });
      if (!row) return undefined;
      
      return {
        ...this.mapUserRow(row)!,
        passwordHash: row.password_hash || ''
      };
    } catch (err: any) {
      this.logger.error(`Failed to find user: ${username}`, err);
      return undefined;
    }
  }

  public async addUser(user: User & { passwordHash: string }) {
    await this.init();
    
    this.validateString(user.username, 'Username');
    this.validateString(user.name, 'Name');
    this.validateString(user.passwordHash, 'Password hash');
    this.validateString(user.role, 'Role');

    try {
      const check = await this.findUserByUsername(user.username);
      if (check) throw new Error(`User '${user.username}' already exists`);

      await prisma.user.create({
        data: {
          id: user.id,
          username: user.username.trim(),
          name: user.name.trim(),
          email: user.email?.trim() || null,
          phone_number: user.phoneNumber?.trim() || null,
          roleName: user.role.trim(),
          status: user.status || 'Active',
          password_hash: user.passwordHash,
          base_salary: this.validatePositiveNumber(user.baseSalary || 0, 'Base salary'),
          registered_device_id: user.registeredDeviceId || null,
          registered_device_name: user.registeredDeviceName || null,
          registered_device_date: user.registeredDeviceDate || null,
          last_attendance_device_name: user.lastAttendanceDeviceName || null,
          last_attendance_id: user.lastAttendanceDeviceId || null,
          custom_permissions: user.customPermissions ? JSON.stringify(user.customPermissions) : null,
          created_at: user.createdAt || this.getCurrentTimestamp()
        }
      });

      const { passwordHash, ...cleanUser } = user;
      this.logger.info(`User created: ${user.username}`);
      return cleanUser;
    } catch (err: any) {
      this.logger.error(`Failed to create user: ${user.username}`, err);
      throw err;
    }
  }

  public async updateUser(id: string, update: Partial<Omit<User, 'id' | 'createdAt'>>) {
    await this.init();
    
    this.validateString(id, 'User ID');

    try {
      const check = await prisma.user.findUnique({ where: { id } });
      if (!check) throw new Error('User not found');

      const data: any = {};
      if (update.username !== undefined) data.username = this.validateString(update.username, 'Username');
      if (update.name !== undefined) data.name = this.validateString(update.name, 'Name');
      if (update.email !== undefined) data.email = update.email?.trim() || null;
      if (update.phoneNumber !== undefined) data.phone_number = update.phoneNumber?.trim() || null;
      if (update.role !== undefined) data.roleName = this.validateString(update.role, 'Role');
      if (update.status !== undefined) data.status = update.status;
      if (update.baseSalary !== undefined) data.base_salary = this.validatePositiveNumber(update.baseSalary, 'Base salary');
      if (update.registeredDeviceId !== undefined) data.registered_device_id = update.registeredDeviceId;
      if (update.registeredDeviceName !== undefined) data.registered_device_name = update.registeredDeviceName;
      if (update.registeredDeviceDate !== undefined) data.registered_device_date = update.registeredDeviceDate;
      if (update.lastAttendanceDeviceName !== undefined) data.last_attendance_device_name = update.lastAttendanceDeviceName;
      if (update.lastAttendanceDeviceId !== undefined) data.last_attendance_id = update.lastAttendanceDeviceId;
      if (update.customPermissions !== undefined) {
        data.custom_permissions = update.customPermissions ? JSON.stringify(update.customPermissions) : null;
      }

      const updated = await prisma.user.update({ where: { id }, data });
      this.logger.info(`User updated: ${id}`);
      return this.mapUserRow(updated)!;
    } catch (err: any) {
      this.logger.error(`Failed to update user: ${id}`, err);
      throw err;
    }
  }

  public async deleteUser(id: string) {
    await this.init();
    
    this.validateString(id, 'User ID');

    try {
      const user = await prisma.user.findUnique({ where: { id } });
      if (!user) throw new Error('User not found');
      
      const userToReturn = this.mapUserRow(user)!;
      await prisma.user.delete({ where: { id } });
      this.logger.info(`User deleted: ${id}`);
      return userToReturn;
    } catch (err: any) {
      this.logger.error(`Failed to delete user: ${id}`, err);
      throw err;
    }
  }

  public async updateUserPassword(id: string, passwordHash: string) {
    await this.init();
    
    this.validateString(id, 'User ID');
    this.validateString(passwordHash, 'Password hash');

    try {
      const check = await prisma.user.findUnique({ where: { id } });
      if (!check) throw new Error('User not found');
      
      await prisma.user.update({
        where: { id },
        data: { password_hash: passwordHash }
      });
      this.logger.info(`Password updated for user: ${id}`);
      return true;
    } catch (err: any) {
      this.logger.error(`Failed to update password for user: ${id}`, err);
      throw err;
    }
  }

  // ===== ROLES API =====

  public async getRoles(limit?: number, offset?: number) {
    await this.init();
    const { take, skip } = this.sanitizePagination(limit, offset);
    
    try {
      const rows = await prisma.role.findMany({
        take,
        skip,
        orderBy: { name: 'asc' }
      });
      return rows.map(r => this.mapRoleRow(r)!).filter(Boolean);
    } catch (err: any) {
      this.logger.error('Failed to fetch roles', err);
      throw new Error('Unable to fetch roles');
    }
  }

  public async createRole(role: Omit<Role, 'id'>) {
    await this.init();
    
    this.validateString(role.name, 'Role name');

    try {
      const conflict = await prisma.role.findFirst({
        where: { name: role.name.trim() }
      });
      if (conflict) throw new Error(`Role '${role.name}' already exists`);

      const newId = this.generateId('role');
      await prisma.role.create({
        data: {
          id: newId,
          name: role.name.trim(),
          description: role.description?.trim() || '',
          permissions: JSON.stringify(role.permissions),
          is_system: role.isSystem ? true : false
        }
      });

      this.logger.info(`Role created: ${role.name}`);
      return { ...role, id: newId };
    } catch (err: any) {
      this.logger.error(`Failed to create role: ${role.name}`, err);
      throw err;
    }
  }

  public async updateRole(id: string, update: Partial<Omit<Role, 'id'>>) {
    await this.init();
    
    this.validateString(id, 'Role ID');

    try {
      const check = await prisma.role.findUnique({ where: { id } });
      if (!check) throw new Error('Role not found');
      
      const existing = this.mapRoleRow(check)!;

      if (existing.isSystem && update.name && update.name !== existing.name) {
        throw new Error('System roles cannot be renamed');
      }

      const data: any = {};
      if (update.name !== undefined) data.name = this.validateString(update.name, 'Role name');
      if (update.description !== undefined) data.description = update.description?.trim() || '';
      if (update.permissions !== undefined) data.permissions = JSON.stringify(update.permissions);
      if (update.isSystem !== undefined) data.is_system = update.isSystem ? true : false;

      const updated = await prisma.role.update({ where: { id }, data });
      this.logger.info(`Role updated: ${id}`);
      return this.mapRoleRow(updated)!;
    } catch (err: any) {
      this.logger.error(`Failed to update role: ${id}`, err);
      throw err;
    }
  }

  public async deleteRole(id: string) {
    await this.init();
    
    this.validateString(id, 'Role ID');

    try {
      const check = await prisma.role.findUnique({ where: { id } });
      if (!check) throw new Error('Role not found');
      
      const roleToDelete = this.mapRoleRow(check)!;
      if (roleToDelete.isSystem) throw new Error('System roles cannot be deleted');

      await prisma.role.delete({ where: { id } });
      this.logger.info(`Role deleted: ${id}`);
      return roleToDelete;
    } catch (err: any) {
      this.logger.error(`Failed to delete role: ${id}`, err);
      throw err;
    }
  }

  // ===== AUDIT LOGS API =====

  public async getAuditLogs(limit = 100, offset = 0) {
    await this.init();
    const { take, skip } = this.sanitizePagination(limit, offset);
    
    try {
      const rows = await prisma.auditLog.findMany({
        orderBy: { timestamp: 'desc' },
        take,
        skip
      });
      return rows.map(r => this.mapAuditLog(r)!).filter(Boolean);
    } catch (err: any) {
      this.logger.error('Failed to fetch audit logs', err);
      throw new Error('Unable to fetch audit logs');
    }
  }

  public async addAuditLog(log: Omit<AuditLogEntry, 'id' | 'timestamp'>) {
    await this.init();
    
    this.validateString(log.username, 'Username');
    this.validateString(log.userFullName, 'User full name');
    this.validateString(log.action, 'Action');

    try {
      const newId = this.generateId('log');
      const ts = this.getCurrentTimestamp();

      await prisma.auditLog.create({
        data: {
          id: newId,
          username: log.username.trim(),
          user_full_name: log.userFullName.trim(),
          action: log.action.trim(),
          timestamp: ts,
          ip_address: log.ipAddress || ''
        }
      });

      this.logger.info(`Audit log created: ${log.action} by ${log.username}`);
      return { id: newId, ...log, timestamp: ts };
    } catch (err: any) {
      this.logger.error('Failed to create audit log', err);
      throw err;
    }
  }

  // ===== ITEMS API =====

  public async getItems(limit?: number, offset?: number) {
    await this.init();
    const { take, skip } = this.sanitizePagination(limit, offset);
    
    try {
      const rows = await prisma.inventoryItem.findMany({
        take,
        skip,
        orderBy: { name: 'asc' }
      });
      return rows.map(r => this.mapItem(r)!).filter(Boolean);
    } catch (err: any) {
      this.logger.error('Failed to fetch items', err);
      throw new Error('Unable to fetch inventory items');
    }
  }

  public async getItem(id: string) {
    await this.init();
    
    this.validateString(id, 'Item ID');

    try {
      const row = await prisma.inventoryItem.findUnique({ where: { id } });
      if (!row) return undefined;
      return this.mapItem(row)!;
    } catch (err: any) {
      this.logger.error(`Failed to fetch item: ${id}`, err);
      throw new Error('Unable to fetch item');
    }
  }

  public async createItem(item: Omit<InventoryItem, 'id' | 'updatedAt' | 'lastUpdatedBy'>, username: string) {
    await this.init();
    
    this.validateString(item.name, 'Item name');
    this.validateString(item.category, 'Item category');
    this.validateString(username, 'Username');
    this.validatePositiveNumber(item.quantity, 'Quantity');
    this.validatePositiveNumber(item.minStockLevel, 'Minimum stock level');

    try {
      if (item.sku?.trim()) {
        const check = await prisma.inventoryItem.findFirst({
          where: { sku: item.sku.trim() }
        });
        if (check) throw new Error(`Item with SKU '${item.sku}' already exists`);
      }

      const newId = this.generateId('item');
      const ts = this.getCurrentTimestamp();

      await prisma.inventoryItem.create({
        data: {
          id: newId,
          name: item.name.trim(),
          category: item.category.trim(),
          sku: item.sku?.trim() || null,
          quantity: Number(item.quantity),
          min_stock_level: Number(item.minStockLevel),
          description: item.description?.trim() || '',
          last_updated_by: username.trim(),
          updated_at: ts
        }
      });

      const newItem: InventoryItem = {
        ...item,
        id: newId,
        lastUpdatedBy: username,
        updatedAt: ts
      };

      if (item.quantity > 0) {
        const userObj = await this.findUserByUsername(username);
        await this.addActivity({
          id: this.generateId('act'),
          itemId: newItem.id,
          itemName: newItem.name,
          category: newItem.category,
          type: 'IN',
          quantity: newItem.quantity,
          beforeQuantity: 0,
          afterQuantity: newItem.quantity,
          username: username,
          userFullName: userObj?.name || username,
          remarks: 'Initial stock level upon asset registration.',
          timestamp: newItem.updatedAt
        });
      }

      await this.checkLowStockAndAlert(newItem);
      this.logger.info(`Item created: ${item.name}`);
      return newItem;
    } catch (err: any) {
      this.logger.error(`Failed to create item: ${item.name}`, err);
      throw err;
    }
  }

  public async updateItem(id: string, update: Partial<Omit<InventoryItem, 'id' | 'quantity' | 'updatedAt'>>, username: string) {
    await this.init();
    
    this.validateString(id, 'Item ID');
    this.validateString(username, 'Username');

    try {
      const check = await prisma.inventoryItem.findUnique({ where: { id } });
      if (!check) throw new Error('Item not found');

      if (update.sku?.trim()) {
        const skuCheck = await prisma.inventoryItem.findFirst({
          where: { id: { not: id }, sku: update.sku.trim() }
        });
        if (skuCheck) throw new Error(`Another item with SKU '${update.sku}' already exists`);
      }

      const data: any = {};
      if (update.name !== undefined) data.name = this.validateString(update.name, 'Item name');
      if (update.category !== undefined) data.category = this.validateString(update.category, 'Item category');
      if (update.sku !== undefined) data.sku = update.sku?.trim() || null;
      if (update.minStockLevel !== undefined) {
        data.min_stock_level = this.validatePositiveNumber(update.minStockLevel, 'Minimum stock level');
      }
      if (update.description !== undefined) data.description = update.description?.trim() || '';

      const ts = this.getCurrentTimestamp();
      data.last_updated_by = username.trim();
      data.updated_at = ts;

      const updated = await prisma.inventoryItem.update({ where: { id }, data });
      const mappedItem = this.mapItem(updated)!;
      await this.checkLowStockAndAlert(mappedItem);
      this.logger.info(`Item updated: ${id}`);
      return mappedItem;
    } catch (err: any) {
      this.logger.error(`Failed to update item: ${id}`, err);
      throw err;
    }
  }

  public async adjustStock(id: string, change: { type: 'IN' | 'OUT'; quantity: number; remarks: string }, username: string) {
    await this.init();
    
    this.validateString(id, 'Item ID');
    this.validateString(username, 'Username');
    
    if (!change.type || !['IN', 'OUT'].includes(change.type)) {
      throw new Error('Type must be either IN or OUT');
    }
    this.validatePositiveNumber(change.quantity, 'Quantity');

    try {
      const { beforeQty, afterQty, updated, ts } = await this.executeStockAdjustmentTransaction(
        id,
        change,
        username
      );

      const mappedItem = this.mapItem(updated)!;
      const userObj = await this.findUserByUsername(username);

      const activity = await this.addActivity({
        id: this.generateId('act'),
        itemId: id,
        itemName: mappedItem.name,
        category: mappedItem.category,
        type: change.type,
        quantity: change.quantity,
        beforeQuantity: beforeQty,
        afterQuantity: afterQty,
        username: username,
        userFullName: userObj?.name || username,
        remarks: change.remarks?.trim() || 'Stock adjusted',
        timestamp: ts
      });

      await this.checkLowStockAndAlert(mappedItem);
      this.logger.info(`Stock adjusted for item: ${id} (${change.type} ${change.quantity})`);
      
      return {
        success: true,
        item: mappedItem,
        activity
      };
    } catch (err: any) {
      this.logger.error(`Failed to adjust stock for item: ${id}`, err);
      throw err;
    }
  }

  public async deleteItem(id: string) {
    await this.init();
    
    this.validateString(id, 'Item ID');

    try {
      const check = await prisma.inventoryItem.findUnique({ where: { id } });
      if (!check) throw new Error('Item not found');
      
      const itemToReturn = this.mapItem(check)!;
      await prisma.inventoryItem.delete({ where: { id } });
      this.logger.info(`Item deleted: ${id}`);
      return itemToReturn;
    } catch (err: any) {
      this.logger.error(`Failed to delete item: ${id}`, err);
      throw err;
    }
  }

  /**
   * Batch create items for bulk imports
   */
  public async createItemsBatch(items: Array<Omit<InventoryItem, 'id' | 'updatedAt' | 'lastUpdatedBy'>>, username: string) {
    await this.init();
    this.validateString(username, 'Username');

    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Items array cannot be empty');
    }

    try {
      const createdItems: InventoryItem[] = [];
      
      for (const item of items) {
        const created = await this.createItem(item, username);
        createdItems.push(created);
      }

      this.logger.info(`Batch created ${createdItems.length} items`);
      return createdItems;
    } catch (err: any) {
      this.logger.error('Failed to batch create items', err);
      throw err;
    }
  }

  // ===== ACTIVITIES API =====

  public async getActivities(limit = 100, offset = 0) {
    await this.init();
    const { take, skip } = this.sanitizePagination(limit, offset);
    
    try {
      const rows = await prisma.stockActivity.findMany({
        orderBy: { timestamp: 'desc' },
        take,
        skip
      });
      return rows.map(r => this.mapActivity(r)!).filter(Boolean);
    } catch (err: any) {
      this.logger.error('Failed to fetch activities', err);
      throw new Error('Unable to fetch activities');
    }
  }

  public async addActivity(activity: StockActivity) {
    await this.init();
    
    this.validateString(activity.id, 'Activity ID');
    this.validateString(activity.itemId, 'Item ID');
    this.validateString(activity.username, 'Username');

    try {
      await prisma.stockActivity.create({
        data: {
          id: activity.id,
          item_id: activity.itemId,
          item_name: activity.itemName?.trim() || '',
          category: activity.category?.trim() || '',
          type: activity.type,
          quantity: Number(activity.quantity),
          before_quantity: Number(activity.beforeQuantity),
          after_quantity: Number(activity.afterQuantity),
          username: activity.username.trim(),
          user_full_name: activity.userFullName?.trim() || '',
          remarks: activity.remarks?.trim() || '',
          timestamp: activity.timestamp
        }
      });
      return activity;
    } catch (err: any) {
      this.logger.error('Failed to create activity', err);
      throw err;
    }
  }

  // ===== NOTIFICATIONS API =====

  public async getNotifications(limit = 100, offset = 0, unreadOnly = false) {
    await this.init();
    const { take, skip } = this.sanitizePagination(limit, offset);
    
    try {
      const rows = await prisma.notification.findMany({
        where: unreadOnly ? { is_read: false } : undefined,
        orderBy: { timestamp: 'desc' },
        take,
        skip
      });
      return rows.map(r => this.mapNotification(r)!).filter(Boolean);
    } catch (err: any) {
      this.logger.error('Failed to fetch notifications', err);
      throw new Error('Unable to fetch notifications');
    }
  }

  public async addNotification(notification: Omit<NotificationAlert, 'id' | 'timestamp' | 'isRead'>) {
    await this.init();
    
    this.validateString(notification.type, 'Notification type');
    this.validateString(notification.title, 'Notification title');
    this.validateString(notification.message, 'Notification message');

    try {
      const newId = this.generateId('notif');
      const ts = this.getCurrentTimestamp();

      await prisma.notification.create({
        data: {
          id: newId,
          type: notification.type,
          title: notification.title.trim(),
          message: notification.message.trim(),
          item_id: notification.itemId || null,
          is_read: false,
          timestamp: ts
        }
      });

      this.logger.info(`Notification created: ${notification.title}`);
      return { id: newId, ...notification, timestamp: ts, isRead: false };
    } catch (err: any) {
      this.logger.error('Failed to create notification', err);
      throw err;
    }
  }

  public async markNotificationAsRead(id: string) {
    await this.init();
    
    this.validateString(id, 'Notification ID');

    try {
      await prisma.notification.update({
        where: { id },
        data: { is_read: true }
      });
      this.logger.info(`Notification marked as read: ${id}`);
      return true;
    } catch (err: any) {
      this.logger.error(`Failed to mark notification as read: ${id}`, err);
      throw err;
    }
  }

  // ===== TENANT API (WITH PAGINATION) =====

  public async getTenants(limit?: number, offset?: number) {
    await this.init();
    const { take, skip } = this.sanitizePagination(limit, offset);
    
    try {
      const rows = await prisma.tenant.findMany({
        take,
        skip,
        orderBy: { created_at: 'desc' }
      });
      return rows.map(r => this.mapTenant(r)!).filter(Boolean);
    } catch (err: any) {
      this.logger.error('Failed to fetch tenants', err);
      throw new Error('Unable to fetch tenants');
    }
  }

  // ===== RENT PAYMENT API (WITH PAGINATION) =====

  public async getRentPayments(limit?: number, offset?: number) {
    await this.init();
    const { take, skip } = this.sanitizePagination(limit, offset);
    
    try {
      const rows = await prisma.rentPayment.findMany({
        take,
        skip,
        orderBy: { created_at: 'desc' }
      });
      return rows.map(r => this.mapRentPayment(r)!).filter(Boolean);
    } catch (err: any) {
      this.logger.error('Failed to fetch rent payments', err);
      throw new Error('Unable to fetch rent payments');
    }
  }

  // ===== SALARY PAYMENT API (WITH PAGINATION) =====

  public async getSalaryPayments(limit?: number, offset?: number) {
    await this.init();
    const { take, skip } = this.sanitizePagination(limit, offset);
    
    try {
      const rows = await prisma.salaryPayment.findMany({
        take,
        skip,
        orderBy: { created_at: 'desc' }
      });
      return rows.map(r => this.mapSalaryPayment(r)!).filter(Boolean);
    } catch (err: any) {
      this.logger.error('Failed to fetch salary payments', err);
      throw new Error('Unable to fetch salary payments');
    }
  }

  // ===== HELPER METHODS =====

  private async checkLowStockAndAlert(item: InventoryItem) {
    try {
      if (item.quantity <= item.minStockLevel && item.minStockLevel > 0) {
        await this.addNotification({
          type: 'LOW_STOCK',
          title: `Low Stock Alert: ${item.name}`,
          message: `Item "${item.name}" has fallen below minimum stock level. Current: ${item.quantity}, Minimum: ${item.minStockLevel}`,
          itemId: item.id
        });
      }
    } catch (err: any) {
      this.logger.warn('Failed to create low stock alert', err);
    }
  }

  private async seedData() {
    try {
      // Check if roles already exist
      const existingRoles = await prisma.role.count();
      if (existingRoles > 0) {
        this.logger.info('Database already seeded with roles');
        return;
      }

      // Seed default roles
      await prisma.role.create({
        data: {
          id: this.generateId('role'),
          name: 'Administrator',
          description: 'Full system access',
          permissions: JSON.stringify({ all: true }),
          is_system: true
        }
      });

      await prisma.role.create({
        data: {
          id: this.generateId('role'),
          name: 'Manager',
          description: 'Manage inventory and staff',
          permissions: JSON.stringify({ 
            inventory: true, 
            users: true, 
            audit: true 
          }),
          is_system: true
        }
      });

      await prisma.role.create({
        data: {
          id: this.generateId('role'),
          name: 'User',
          description: 'Basic user access',
          permissions: JSON.stringify({ 
            inventory: true,
            audit: false 
          }),
          is_system: true
        }
      });

      this.logger.info('Database seed completed with default roles');
    } catch (err: any) {
      this.logger.error('Failed to seed database', err);
    }
  }
}

export { Database };
export default new Database();
