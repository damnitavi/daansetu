import { describe, expect, it } from 'vitest';
import { matchCommand, matchLanguage } from './commands';

describe('voice commands', () => {
  it('understands the same action in Hindi, Odia, English and romanised speech', () => {
    for (const text of ['print my checklist', 'प्रिंट करो', 'ପ୍ରିଣ୍ଟ କର', 'print karo']) {
      expect(matchCommand(text)).toEqual({ action: 'print', lang: undefined });
    }
    for (const text of ['read it aloud', 'पढ़कर सुनाओ', 'ପଢ଼ି ଶୁଣାଅ', 'padhkar sunao']) {
      expect(matchCommand(text)).toEqual({ action: 'read', lang: undefined });
    }
    for (const text of ['share on whatsapp', 'व्हाट्सऐप पर भेजो', 'ହ୍ୱାଟସଆପରେ ପଠାଅ']) {
      expect(matchCommand(text)).toEqual({ action: 'share', lang: undefined });
    }
    for (const text of ['start again', 'फिर से शुरू', 'ପୁଣି ଆରମ୍ଭ']) {
      expect(matchCommand(text)?.action).toBe('restart');
    }
    for (const text of ['my application was rejected', 'मेरा आवेदन रद्द हुआ', 'ମୋ ଆବେଦନ ରଦ୍ଦ ହେଲା']) {
      expect(matchCommand(text)?.action).toBe('rejection');
    }
    for (const text of ['i do not know', 'pata nahi', 'मुझे नहीं पता', 'ମୁଁ ଜାଣି ନାହିଁ']) {
      expect(matchCommand(text)?.action).toBe('dont_know');
    }
  });

  it('prefers the longer phrase, so "start again" is not heard as "again"', () => {
    expect(matchCommand('start again')?.action).toBe('restart');
    expect(matchCommand('repeat again')?.action).toBe('repeat');
  });

  it('does not treat answers as commands', () => {
    for (const text of ['yes', 'no', 'haan', 'nahi', 'haan ji', 'ହଁ', '28', 'khordha', 'my husband passed away']) {
      expect(matchCommand(text)).toBeNull();
    }
  });

  it('switches language by name, including inside a longer request', () => {
    expect(matchCommand('change language to odia')).toEqual({ action: 'language', lang: 'or' });
    expect(matchCommand('hindi')).toEqual({ action: 'language', lang: 'hi' });
    expect(matchCommand('english mein bolo')?.lang).toBe('en');
    // A language word inside a long sentence is not a switch request.
    expect(matchCommand('my daughter studies in an english medium school in cuttack')).toBeNull();
  });

  it('recognises language names for the picker', () => {
    expect(matchLanguage('ओड़िया')).toBe('or');
    expect(matchLanguage('ଓଡ଼ିଆ')).toBe('or');
    expect(matchLanguage('Odia')).toBe('or');
    expect(matchLanguage('english')).toBe('en');
    expect(matchLanguage('हिंदी')).toBe('hi');
    expect(matchLanguage('hello')).toBeNull();
  });
});
