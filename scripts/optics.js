const tabList = document.querySelector('#optics-tabs');
const tabs = Array.from(tabList.querySelectorAll('a'));
const panels = tabs.map(tab => document.getElementById(tab.hash.slice(1)));

tabList.setAttribute('role', 'tablist');
tabs.forEach((tab, index) => {
  const panel = panels[index];
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', panel.id);
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', tab.id);
  panel.tabIndex = 0;
});

function showTab(selected) {
  tabs.forEach((tab, index) => {
    const active = tab === selected;
    tab.setAttribute('aria-selected', active);
    tab.tabIndex = active ? 0 : -1;
    panels[index].hidden = !active;
  });
}

function showLinkedTab() {
  showTab(tabs.find(tab => tab.hash === location.hash) ?? tabs[0]);
}

function activateTab(tab) {
  if (tab.hash !== location.hash) history.pushState(null, '', tab.hash);
  showTab(tab);
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    activateTab(tab);
  });

  tab.addEventListener('keydown', event => {
    const destinations = {
      ArrowLeft: tabs[(index + tabs.length - 1) % tabs.length],
      ArrowRight: tabs[(index + 1) % tabs.length],
      Home: tabs[0],
      End: tabs.at(-1),
      ' ': tab,
    };
    const destination = destinations[event.key];
    if (!tabs.includes(destination)) return;
    event.preventDefault();
    activateTab(destination);
    destination.focus();
  });
});

showLinkedTab();
window.addEventListener('hashchange', showLinkedTab);

function calculator(id, calculate) {
  const form = document.getElementById(id);
  const output = form.querySelector('output');
  form.addEventListener('submit', event => {
    event.preventDefault();
    output.value = calculate(form.elements);
  });
}

calculator('actual-focus', fields => {
  const power = fields.power.valueAsNumber;
  const distance = fields.distance.valueAsNumber;
  const focus = 100 / (100 / distance - power);
  return `Actual focusing distance: ${focus.toFixed(2)} cm\nApparent distance: ${distance.toFixed(2)} cm`;
});

calculator('thin-lens', fields => {
  const object = fields.objectDistance.valueAsNumber;
  const focal = fields.focalLength.valueAsNumber;
  const image = focal * object / (object - focal);
  const k = object / focal;
  const j = image / focal;
  return [
    `Image distance: ${image.toFixed(2)} cm`,
    `Magnification: ${(-j / k).toFixed(2)}`,
    `Object distance (k): ${k.toFixed(2)} focal units`,
    `Image distance (j): ${j.toFixed(2)} focal units`,
  ].join('\n');
});

calculator('adjusted-focus', fields => {
  const focal = fields.infinityFocus.valueAsNumber;
  const object = fields.objectDistance.valueAsNumber;
  const adjustedFocal = focal * object / (focal + object);
  return `Adjusted focal length: ${adjustedFocal.toFixed(4)} cm`;
});

calculator('aperture', fields => {
  const focalLength = document.getElementById('dof-focal-length');
  if (!focalLength.reportValidity()) return '';
  const fNumber = focalLength.valueAsNumber / fields.diameter.valueAsNumber * 10;
  return `F-number: ${fNumber.toFixed(1)}`;
});

calculator('total-dof', fields => {
  const focal = fields.focalLength.valueAsNumber;
  const fNumber = fields.fNumber.valueAsNumber;
  const circleOfConfusion = fields.circleOfConfusion.valueAsNumber;
  const image = fields.imageDistance.valueAsNumber;

  const r = circleOfConfusion / (focal * 10);
  const j = image / focal;
  const k = j / (j - 1);
  const objectAngle = 360 * Math.atan(1 / (2 * fNumber * k)) / Math.PI;
  const imageAngle = 360 * Math.atan(1 / (2 * fNumber * j)) / Math.PI;
  const nearImage = j / (1 - fNumber * r);
  const farImage = j / (1 + fNumber * r);
  const nearObject = j / (j - 1 + fNumber * r);
  const farObject = j / (j - 1 - fNumber * r);
  const depth = (farObject - nearObject) * focal;

  return [
    `Total depth of field: ${depth.toFixed(4)} cm`,
    `Circle of confusion (r): ${r} focal units`,
    `Object distance (k): ${k.toFixed(4)} focal units`,
    `Image distance (j): ${j.toFixed(4)} focal units`,
    `Aperture angle from object: ${objectAngle.toFixed(2)}°`,
    `Aperture angle from image: ${imageAngle.toFixed(2)}°`,
    `Near and far image distances: ${nearImage.toFixed(4)} and ${farImage.toFixed(4)} focal units`,
    `Near and far object distances: ${nearObject.toFixed(4)} and ${farObject.toFixed(4)} focal units`,
  ].join('\n');
});

const axialPower = document.getElementById('axial-power');

calculator('measured-axial', fields => {
  if (!axialPower.reportValidity()) return '';
  const image = 1000 / axialPower.valueAsNumber;
  const measured = fields.axialLength.valueAsNumber;
  const emmetropic = measured * image / (measured + image);
  return `Emmetropic retinal distance: ${emmetropic.toFixed(3)} mm\nAxial elongation: ${(measured - emmetropic).toFixed(3)} mm`;
});

calculator('estimated-axial', fields => {
  if (!axialPower.reportValidity()) return '';
  const image = 1000 / axialPower.valueAsNumber;
  const emmetropic = fields.axialLength.valueAsNumber;
  const retinal = emmetropic * image / (image - emmetropic);
  return `Retinal distance: ${retinal.toFixed(3)} mm\nAxial elongation: ${(retinal - emmetropic).toFixed(3)} mm`;
});
