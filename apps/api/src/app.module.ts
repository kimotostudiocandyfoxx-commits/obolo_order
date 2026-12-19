import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
import { BillingController } from './billing/billing.controller';
import { BillingService } from './billing/billing.service';
import { CheckoutService } from './billing/checkout.service';
import { KomojuService } from './billing/komoju.service';
import { OrderPassService } from './billing/order-pass.service';
import { PayController } from './billing/pay.controller';
import { PayService } from './billing/pay.service';
import { AdminMediaR2Controller } from './admin/media-r2.controller';
import { AdminStandInInviterController } from './admin/stand-in-inviter.controller';
import { AdminReportsController } from './admin/reports.controller';
import { CommsController } from './comms/comms.controller';
import { PushController } from './push/push.controller';
import { PushService } from './push/push.service';
import { CommsService } from './comms/comms.service';
import { ComposeController } from './compose/compose.controller';
import { ComposeService } from './compose/compose.service';
import { SongService } from './compose/song.service';
import { SongTweakService } from './compose/song-tweak.service';
import { SongVoiceService } from './compose/song-voice.service';
import { SongTitleVoiceService } from './compose/song-title-voice.service';
import { SongRetitleService } from './compose/song-retitle.service';
import { TitleVoiceBackfillController } from './compose/title-voice-backfill.controller';
import { VoiceController } from './voice/voice.controller';
import { LineVoiceService } from './voice/line-voice.service';
import { VoiceService } from './voice/voice.service';
import { BatiVoiceService } from './voice/bati-voice.service';
import { fishVoiceModels, VOICE_MODELS } from './voice/voice-models';
import { AppConfig, CONFIG } from './config';
import { BuddyController } from './buddy/buddy.controller';
import { BuddyService } from './buddy/buddy.service';
import { AssistService } from './buddy/assist.service';
import { CompassService } from './buddy/compass.service';
import { StoryService } from './buddy/story.service';
import { PictureService } from './buddy/picture.service';
import { HealthController } from './health.controller';
import { MicDiagController } from './diag/mic-diag.controller';
import { DachiController } from './dachi/dachi.controller';
import { DachiService } from './dachi/dachi.service';
import { OboloCardService } from './dachi/obolo-card.service';
import { DachiVoiceService } from './dachi/dachi-voice.service';
import { DachiGroupService } from './dachi/dachi-group.service';
import { BluenaSearchController } from './buddy/bluena-search.controller';
import { DachiVoiceDraftService } from './dachi/voice-draft.service';
import { CuteVoiceService } from './dachi/cute-voice.service';
import { VoiceTakesCleanupController } from './dachi/voice-takes-cleanup.controller';
import { VoiceModelsRemakeController } from './voice/voice-models-remake.controller';
import { FindsController } from './finds/finds.controller';
import { FindsService } from './finds/finds.service';
import { MoonWorksController } from './moon/moon-works.controller';
import { MoonWorksService } from './moon/moon-works.service';
import { SpellController } from './moon/spell.controller';
import { SpellService } from './moon/spell.service';
import { IncantService } from './moon/incant.service';
import { LyricsService } from './moon/lyrics.service';
import { ArtTitleService } from './moon/art-title.service';
import { SpellToolsController } from './moon/spell-tools.controller';
import { SpellBookService } from './moon/spell-book.service';
import { BatiTalksPurgeController, RoomsController } from './moon/rooms.controller';
import { RoomsService } from './moon/rooms.service';
import { TalksService } from './moon/talks.service';
import { TalksPurgeService } from './moon/talks-purge.service';
import { MoonCompassService } from './moon/moon-compass.service';
import { CraftController } from './craft/craft.controller';
import { GameService } from './craft/game.service';
import { GoodsService } from './craft/goods.service';
import { NovelService } from './craft/novel.service';
import { HalfWorkController } from './craft/half-work.controller';
import { HalfWorkService } from './craft/half-work.service';
import { StoryFirstController } from './craft/story-first.controller';
import { StoryFirstService } from './craft/story-first.service';
import { CastChoicesController, CastChoicesService } from './planets/cast-choices.service';
import { InfraModule } from './infra/infra.module';
import { LinksController } from './links/links.controller';
import { LinksService } from './links/links.service';
import { InvitesController } from './invites/invites.controller';
import { InvitesService } from './invites/invites.service';
import { MediaController } from './media/media.controller';
import { FilesController } from './media/files.controller';
import { FilesService } from './media/files.service';
import { MediaService } from './media/media.service';
import { R2MoveService } from './media/r2-move.service';
import { SaturnController, SaturnPlazasController, SaturnUsersController } from './saturn/saturn.controller';
import { PlazaService } from './saturn/plaza.service';
import { JupiterController } from './jupiter/jupiter.controller';
import { JupiterService } from './jupiter/jupiter.service';
import { MarsController } from './mars/mars.controller';
import { PlanetPostsController } from './planets/planet-posts.controller';
import { PlanetPostsService } from './planets/planet-posts.service';
import { OshiController, PlanetHomeController } from './planets/planet-home.controller';
import { ChangeablesController } from './planets/changeables.controller';
import { PlanetHomeService } from './planets/planet-home.service';
import { WorkSafetyController } from './planets/work-safety.controller';
import { WorkSafetyService } from './planets/work-safety.service';
import { ContinentsController, PlanetSongsController, PlanetWorksAdminController, PlanetWorksController } from './planets/continents.controller';
import { PlanetSongsService } from './planets/planet-songs.service';
import { ContinentsService } from './planets/continents.service';
import { PlanetWorksService } from './planets/planet-works.service';
import { AdminRadioController, BluenaController, RadioController } from './radio/radio.controller';
import { RadioService } from './radio/radio.service';
import { MarsService } from './mars/mars.service';
import { InternalJobsController, JobsController } from './jobs/jobs.controller';
import { JobsService } from './jobs/jobs.service';
import { MvController } from './mv/mv.controller';
import { MvService } from './mv/mv.service';
import { SaturnService } from './saturn/saturn.service';
import { LookController } from './look/look.controller';
import { ChibiBackfillController } from './look/chibi-backfill.controller';
import { LookService } from './look/look.service';
import { RepaintR75Controller, RepaintR75Service } from './look/repaint-r75';
import { LookStepsService } from './look/steps.service';
import { PlanetFiguresService } from './look/figures.service';
import { MvPosesService } from './look/mv-poses.service';
import { ChatPosesService } from './look/chat-poses.service';
import { ChatPosesController } from './look/chat-poses.controller';
import { MarsRiderService } from './look/mars-rider.service';
import { AcPersonaService } from './look/ac-persona.service';
import { Head3dService } from './head3d/head3d.service';
import { Persona7Service } from './look/persona7.service';
import { MercuryShipService } from './look/mercury-ship.service';
import { BatiMemoryService } from './look/memory.service';
import { UsersController } from './users/users.controller';
import { VoiceFixController } from './users/voice-fix.controller';
import { HalfController } from './half/half.controller';
import { HalfMakeController } from './half/half-make.controller';
import { HalfMakeService } from './half/half-make.service';
import { HalfSoundController } from './half/half-sound.controller';
import { HalfSoundService } from './half/half-sound.service';
import { HalfNotifyService } from './half/half-notify.service';
import { HalfService } from './half/half.service';
import { VoiceFixService } from './users/voice-fix.service';
import { AccountController } from './users/account.controller';
import { AccountService } from './users/account.service';
import { TesterController } from './users/tester.controller';
import { TesterService } from './users/tester.service';
import { UsersService } from './users/users.service';
import { LedgerService } from './wallet/ledger.service';
import { ManaAdminController } from './wallet/mana-admin.controller';
import { ManaCheckService } from './wallet/mana-check.service';
import { CostService } from './wallet/cost.service';
import { AccessService, SpendGate } from './wallet/access.service';
import { ManaPricesController } from './wallet/mana-prices.controller';
import { WalletController } from './wallet/wallet.controller';
import { PouchController } from './pouch/pouch.controller';
import { PouchService } from './pouch/pouch.service';

import { StorageController } from './storage/storage.controller';
import { StorageGate, StorageService } from './storage/storage.service';
import { StorageWorksService } from './storage/storage-works.service';

/** One module for the demo; split per planet (spec §4.3) as the surface grows. */
@Module({
  imports: [InfraModule],
  controllers: [
    BluenaSearchController,
    HealthController,
    MicDiagController,
    AuthController,
    UsersController,
    VoiceFixController,
    HalfController,
    HalfMakeController,
    HalfSoundController,
    AccountController,
    TesterController,
    WalletController,
    PouchController,
    ManaAdminController,
    BuddyController,
    // before MediaController: GET /media/files must not be read as GET /media/:id
    FilesController,
    MediaController,
    SaturnController,
    SaturnUsersController,
    SaturnPlazasController,
    JupiterController,
    MarsController,
    PlanetPostsController,
    WorkSafetyController,
    ContinentsController,
    PlanetWorksController,
    PlanetSongsController,
    PlanetWorksAdminController,
    PlanetHomeController,
    ChangeablesController,
    OshiController,
    RadioController,
    BluenaController,
    AdminRadioController,
    InvitesController,
    LookController,
    ChatPosesController,
    ChibiBackfillController,
    TitleVoiceBackfillController,
    BillingController,
    PayController,
    ComposeController,
    VoiceController,
    CommsController,
    AdminMediaR2Controller,
    AdminStandInInviterController,
    AdminReportsController,
    PushController,
    MvController,
    JobsController,
    InternalJobsController,
    DachiController,
    VoiceTakesCleanupController,
    VoiceModelsRemakeController,
    FindsController,
    MoonWorksController,
    SpellController,
    SpellToolsController,
    RoomsController,
    BatiTalksPurgeController,
    RepaintR75Controller,
    CraftController,
    StoryFirstController,
    HalfWorkController,
    CastChoicesController,
    LinksController,
    ManaPricesController,
    StorageController,
  ],
  providers: [
    AuthGuard,
    AuthService,
    UsersService,
    VoiceFixService,
    HalfService,
    HalfMakeService,
    HalfSoundService,
    HalfWorkService,
    HalfNotifyService,
    TesterService,
    LedgerService,
    PouchService,
    ManaCheckService,
    CostService,
    AccessService,
    // R18: the making-side requests of a non-member at 0 mana stop (after the guards: the member is known)
    { provide: APP_INTERCEPTOR, useClass: SpendGate },
    // R18: Bluena's room (ふくろの魔法); a full Bluena stops the making-side writes
    StorageService,
    StorageWorksService,
    { provide: APP_INTERCEPTOR, useClass: StorageGate },
    BuddyService,
    AssistService,
    PictureService,
    CompassService,
    StoryService,
    MediaService,
    FilesService,
    // Bunny → R2: the background copy (R2_MIGRATE) and its admin endpoints
    R2MoveService,
    SaturnService,
    PlazaService,
    JupiterService,
    MarsService,
    PlanetPostsService,
    WorkSafetyService,
    PlanetWorksService,
    ContinentsService,
    PlanetSongsService,
    PlanetHomeService,
    RadioService,
    InvitesService,
    LookService,
    LookStepsService,
    PlanetFiguresService,
    MvPosesService,
    ChatPosesService,
    MercuryShipService,
    MarsRiderService,
    AcPersonaService,
    Head3dService,
    Persona7Service,
    BatiMemoryService,
    BillingService,
    PayService,
    OrderPassService,
    KomojuService,
    CheckoutService,
    ComposeService,
    SongService,
    SongTweakService,
    SongVoiceService,
    SongTitleVoiceService,
    SongRetitleService,
    VoiceService,
    LineVoiceService,
    BatiVoiceService,
    { provide: VOICE_MODELS, inject: [CONFIG], useFactory: (c: AppConfig) => fishVoiceModels(c) },
    CommsService,
    PushService,
    MvService,
    JobsService,
    DachiService,
    OboloCardService,
    DachiVoiceService,
    DachiGroupService,
    DachiVoiceDraftService,
    CuteVoiceService,
    FindsService,
    MoonWorksService,
    SpellService,
    IncantService,
    LyricsService,
    ArtTitleService,
    SpellBookService,
    RoomsService,
    TalksService,
    TalksPurgeService,
    RepaintR75Service,
    AccountService,
    MoonCompassService,
    NovelService,
    GameService,
    GoodsService,
    StoryFirstService,
    CastChoicesService,
    LinksService,
  ],
})
export class AppModule {}
