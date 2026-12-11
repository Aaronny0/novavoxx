import { Controller, Get, Put, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions, type AppRequest, type AuthUser } from '../../common/request-context';
import { ApiZodBody, ZBody } from '../../common/zod';
import { BeneficiaryService, beneficiarySchema, type Beneficiary } from './beneficiary.service';

/** Compte qui reçoit les paiements : réservé aux administrateurs (permission admins.manage = propriétaire par défaut). */
@ApiTags('admin · compte de paiement')
@Controller('admin/payment-account')
export class BeneficiaryController {
  constructor(private readonly beneficiary: BeneficiaryService) {}

  @RequirePermissions('admins.manage')
  @Get()
  get(@Query('reveal') reveal?: string) {
    return this.beneficiary.view(reveal === 'true');
  }

  @RequirePermissions('admins.manage')
  @Put()
  @ApiZodBody(beneficiarySchema)
  update(@ZBody(beneficiarySchema) b: Beneficiary, @CurrentUser() u: AuthUser, @Req() req: AppRequest) {
    return this.beneficiary.update(b, u.id, req.ip);
  }
}
