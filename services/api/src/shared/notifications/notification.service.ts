import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type CodePurpose = 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';

export interface OutgoingMessage {
  channel: 'email';
  to: string;
  purpose: CodePurpose;
  code: string;
  expiresInMinutes: number;
  sentAt: Date;
}

/**
 * In-memory outbox used only by automated tests. It lets a test read the code
 * that the application would have delivered to a user.
 */
export class MemoryOutbox {
  private readonly messages: OutgoingMessage[] = [];

  push(message: OutgoingMessage): void {
    this.messages.push(message);
  }

  lastCodeFor(email: string, purpose: CodePurpose): string | undefined {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const m = this.messages[i];
      if (m.to === email && m.purpose === purpose) return m.code;
    }
    return undefined;
  }

  clear(): void {
    this.messages.length = 0;
  }
}

export const memoryOutbox = new MemoryOutbox();

/**
 * Delivers verification and reset codes. Stage 13 adds real email and SMS
 * providers behind the same method. Until then the transport is chosen by
 * NOTIFICATION_TRANSPORT; production must use "disabled" (validated at startup).
 */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private readonly transport: 'log' | 'memory' | 'disabled';

  constructor(config: ConfigService) {
    this.transport = config.get<'log' | 'memory' | 'disabled'>('NOTIFICATION_TRANSPORT', 'log');
  }

  async sendCode(input: {
    to: string;
    purpose: CodePurpose;
    code: string;
    expiresInMinutes: number;
  }): Promise<void> {
    if (this.transport === 'memory') {
      memoryOutbox.push({ channel: 'email', ...input, sentAt: new Date() });
      return;
    }
    if (this.transport === 'log') {
      // Development only. Codes are printed, so this transport is refused in production at startup.
      this.logger.warn(
        `[DEV ONLY] ${input.purpose} code for ${input.to}: ${input.code} (expires in ${input.expiresInMinutes} min)`,
      );
      return;
    }
    // "disabled": codes are stored but not delivered.
    this.logger.debug(`Delivery disabled; ${input.purpose} code was generated for ${input.to}`);
  }
}
