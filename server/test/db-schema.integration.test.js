import { expect, test } from '@jest/globals';
import { randomUUID } from 'node:crypto';
import { createDatabasePool } from '../src/db/pool.js';
import { runMigrations } from '../src/db/migrate.js';
import { createCategory, listCategories } from '../src/modules/category/category.model.js';
import { createDepartment, listDepartments } from '../src/modules/department/department.model.js';
import {
  createTenantMembership,
  findTenantMembership,
} from '../src/modules/tenant-membership/tenant-membership.model.js';
import { createTenant, findTenantBySlug } from '../src/modules/tenant/tenant.model.js';
import { createUser, findUserByEmail } from '../src/modules/user/user.model.js';

const databaseTest = process.env.TEST_DATABASE_URL ? test : test.skip;

databaseTest('domain models read and write tenant records', async () => {
  const pool = createDatabasePool(process.env.TEST_DATABASE_URL);

  try {
    await runMigrations(pool);

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const suffix = randomUUID();
      const tenant = await createTenant(client, {
        name: 'Model Test',
        slug: `model-test-${suffix}`,
      });
      const user = await createUser(client, {
        email: `${suffix}@example.invalid`,
        passwordHash: 'test-hash',
        displayName: 'Model Test',
      });
      const platformAdmin = await client.query(
        `INSERT INTO public.platform_admins (user_id)
         VALUES ($1)
         RETURNING user_id, granted_by_user_id, granted_at`,
        [user.id],
      );
      const department = await createDepartment(client, {
        tenantId: tenant.id,
        name: 'IT',
      });
      const membership = await createTenantMembership(client, {
        tenantId: tenant.id,
        userId: user.id,
        role: 'staff',
        departmentId: department.id,
      });
      const category = await createCategory(client, {
        tenantId: tenant.id,
        name: 'Network',
        defaultDepartmentId: department.id,
      });

      await expect(findTenantBySlug(client, tenant.slug)).resolves.toMatchObject({
        id: tenant.id,
        slug: tenant.slug,
      });
      await expect(findUserByEmail(client, user.email.toUpperCase())).resolves.toMatchObject({
        id: user.id,
        email: user.email,
      });
      expect(platformAdmin.rows[0]).toMatchObject({
        user_id: user.id,
        granted_by_user_id: null,
      });
      await expect(
        findTenantMembership(client, tenant.id, user.id),
      ).resolves.toMatchObject({
        role: membership.role,
        department_id: department.id,
      });
      await expect(listDepartments(client, tenant.id)).resolves.toEqual([
        expect.objectContaining({ id: department.id, name: department.name }),
      ]);
      await expect(listCategories(client, tenant.id)).resolves.toEqual([
        expect.objectContaining({ id: category.id, name: category.name }),
      ]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  } finally {
    await pool.end();
  }
});

databaseTest('tenant-scoped foreign keys reject cross-tenant references', async () => {
  const pool = createDatabasePool(process.env.TEST_DATABASE_URL);

  try {
    await runMigrations(pool);

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const tenantA = await client.query(
        "INSERT INTO public.tenants (name, slug) VALUES ('Tenant A', 'tenant-a') RETURNING id",
      );
      const tenantB = await client.query(
        "INSERT INTO public.tenants (name, slug) VALUES ('Tenant B', 'tenant-b') RETURNING id",
      );
      const user = await client.query(
        `INSERT INTO public.users (email, password_hash, display_name)
         VALUES ('schema-test@example.invalid', 'test-hash', 'Schema Test')
         RETURNING id`,
      );
      const departmentB = await client.query(
        `INSERT INTO public.departments (tenant_id, name)
         VALUES ($1, 'Department B')
         RETURNING id`,
        [tenantB.rows[0].id],
      );

      await expectForeignKeyViolation(
        client,
        `INSERT INTO public.tenant_memberships (tenant_id, user_id, role, department_id)
         VALUES ($1, $2, 'staff', $3)`,
        [tenantA.rows[0].id, user.rows[0].id, departmentB.rows[0].id],
      );

      const membershipA = await client.query(
        `INSERT INTO public.tenant_memberships (tenant_id, user_id, role)
         VALUES ($1, $2, 'student')
         RETURNING user_id`,
        [tenantA.rows[0].id, user.rows[0].id],
      );
      const categoryA = await client.query(
        `INSERT INTO public.categories (tenant_id, name)
         VALUES ($1, 'Category A')
         RETURNING id`,
        [tenantA.rows[0].id],
      );
      const categoryB = await client.query(
        `INSERT INTO public.categories (tenant_id, name)
         VALUES ($1, 'Category B')
         RETURNING id`,
        [tenantB.rows[0].id],
      );
      const ticketB = await client.query(
        `INSERT INTO public.master_tickets (tenant_id, category_id, title)
         VALUES ($1, $2, 'Ticket B')
         RETURNING id`,
        [tenantB.rows[0].id, categoryB.rows[0].id],
      );

      await expectForeignKeyViolation(
        client,
        `INSERT INTO public.child_reports (
           tenant_id, master_ticket_id, reporter_user_id, category_id, title, description
         )
         VALUES ($1, $2, $3, $4, 'Cross-tenant report', 'Must be rejected')`,
        [
          tenantA.rows[0].id,
          ticketB.rows[0].id,
          membershipA.rows[0].user_id,
          categoryA.rows[0].id,
        ],
      );
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  } finally {
    await pool.end();
  }
});

async function expectForeignKeyViolation(client, query, values) {
  await client.query('SAVEPOINT tenant_isolation_check');

  try {
    await client.query(query, values);
    throw new Error('Expected the database to reject a cross-tenant reference');
  } catch (error) {
    if (error.code !== '23503') {
      throw error;
    }

    await client.query('ROLLBACK TO SAVEPOINT tenant_isolation_check');
  }
}
