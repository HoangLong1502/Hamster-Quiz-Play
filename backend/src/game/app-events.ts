import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'events';

@Injectable()
export class AppEvents {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(30);
  }

  emit(event: string, payload?: unknown) {
    this.emitter.emit(event, payload);
  }

  on(event: string, listener: (payload?: unknown) => void) {
    this.emitter.on(event, listener);
  }

  off(event: string, listener: (payload?: unknown) => void) {
    this.emitter.off(event, listener);
  }
}
