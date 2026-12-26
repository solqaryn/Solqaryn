import { instalarRespuestaTactil } from './action-touch-feedback';
describe('Respuesta táctil institucional', () => {
  let cleanup: () => void;
  let button: HTMLButtonElement;
  const dispatch = (target: Element, type: string, id=1, pointerType='touch', isPrimary=true) => {
    const ev = new Event(type,{bubbles:true,cancelable:true});
    Object.defineProperties(ev,{pointerId:{value:id},pointerType:{value:pointerType},isPrimary:{value:isPrimary}});
    target.dispatchEvent(ev);
    return ev;
  };
  beforeEach(() => {
    button=document.createElement('button');
    button.innerHTML='<span>Acción</span>';
    document.body.append(button);
    cleanup=instalarRespuestaTactil(document);
  });
  afterEach(()=>{cleanup();button.remove();});
  it('marca el control correcto sin consumir la pulsación ni generar click',()=>{
    let clicks=0;button.addEventListener('click',()=>clicks++);
    expect(dispatch(button.firstElementChild!,'pointerdown').defaultPrevented).toBe(false);
    expect(button.getAttribute('data-action-pressed')).toBe('true');
    dispatch(button,'pointerup',2);
    expect(button.hasAttribute('data-action-pressed')).toBe(true);
    dispatch(button,'pointerup');
    expect(button.hasAttribute('data-action-pressed')).toBe(false);
    expect(clicks).toBe(0);
  });
  it('retira la señal al cancelar, perder captura, desenfocar o desmontar',()=>{
    for(const event of ['pointercancel','lostpointercapture']) {
      dispatch(button,'pointerdown');expect(button.hasAttribute('data-action-pressed')).toBe(true);
      dispatch(button,event);expect(button.hasAttribute('data-action-pressed')).toBe(false);
    }
    dispatch(button,'pointerdown');window.dispatchEvent(new Event('blur'));
    expect(button.hasAttribute('data-action-pressed')).toBe(false);
    dispatch(button,'pointerdown');cleanup();expect(button.hasAttribute('data-action-pressed')).toBe(false);
  });
  it('no marca controles deshabilitados, inertes ni mouse o punteros secundarios',()=>{
    button.disabled=true;dispatch(button,'pointerdown');expect(button.hasAttribute('data-action-pressed')).toBe(false);
    button.disabled=false;button.setAttribute('aria-disabled','true');dispatch(button,'pointerdown');
    expect(button.hasAttribute('data-action-pressed')).toBe(false);button.removeAttribute('aria-disabled');
    button.setAttribute('inert','');dispatch(button,'pointerdown');expect(button.hasAttribute('data-action-pressed')).toBe(false);
    button.removeAttribute('inert');dispatch(button,'pointerdown',1,'mouse');
    expect(button.hasAttribute('data-action-pressed')).toBe(false);
    dispatch(button,'pointerdown',1,'touch',false);expect(button.hasAttribute('data-action-pressed')).toBe(false);
  });
});
