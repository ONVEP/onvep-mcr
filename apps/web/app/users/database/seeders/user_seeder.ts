import { BaseSeeder } from '@adonisjs/lucid/seeders'

import Role from '#users/models/role'
import User from '#users/models/user'

import { ALL_PERMISSIONS, PERMISSIONS } from '#users/enums/permission'
import { ROLES } from '#users/enums/role'

export default class UserSeeder extends BaseSeeder {
  async run() {
    const adminRole = await Role.updateOrCreate(
      { name: ROLES.ADMIN },
      { permissions: ALL_PERMISSIONS }
    )
    await adminRole.syncPermissions(ALL_PERMISSIONS)

    await Role.updateOrCreate(
      { name: ROLES.USER },
      {
        permissions: [
          PERMISSIONS.liveView,
          PERMISSIONS.liveOperate,
          PERMISSIONS.rundownsViewList,
          PERMISSIONS.rundownsManage,
        ],
      }
    )

    const admin = await User.updateOrCreate(
      { email: 'admin@repo.com' },
      { fullName: 'Administrator', password: '123' }
    )

    await admin.assignRole(adminRole)
  }
}
