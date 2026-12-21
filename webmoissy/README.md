# WebMoissy 3D — Physics-Accurate Spectral Ray-Tracing & ASET Optical Simulator

A real-time 3D WebGL2 continuous-spectrum Monte Carlo ray-tracing simulator, 3D volumetric ray-tree visualizer, and gemological ASET optical workbench for optically transparent isotropic and birefringent crystals.

## Optical Physics & 3D Visualization Features

1. **Full 3D Spectral Path Tracing & 3D Refractive Caustic Stage**
   - Real-time 3D perspective & telecentric camera around crystals mounted on a 3D optical goniometer stage.
   - Liouville solid-angle backward photon gathering renders real-time **3D dispersed rainbow caustics, spherical focal spots, refractive shadows, and 3D glossy crystal reflections** on the stage surface.
   - **Interactive 3D Volumetric Laser Ray-Tree (`R`)**: shoots 3D polychromatic beams (`405–680 nm`) and $o/e$ birefringent rays into the 3D crystal (`Shift+Drag` directly on any 3D surface to aim!).

2. **5 Parametric 3D Crystal Cuts**
   - **Brilliant**: 57/58-facet Standard Round Brilliant (AGS Ideal / Tolkowsky / Fish-Eye / Nailhead).
   - **Asscher**: Royal & Vintage square octagonal step cuts with cropped $45^\circ$ corners and windmill pavilion.
   - **Emerald**: Rectangular octagonal step cuts with uniform inward step tiers and linear pavilion keel.
   - **Cube**: 6-face optical dielectric cube, 18-facet $45^\circ$ chamfered cube prism, and 26-facet `<100>+<111>` cuboctahedron/rhombicuboctahedron.
   - **Sphere**: Exact analytical quadratic sphere (zero polygon approximation), plus plano-convex hemisphere lens & cabochon slices.

3. **Continuous Dispersion & Uniaxial Birefringence**
   - **Diamond ($\text{C}$, Cubic $Fd\bar{3}m$)**: F. Peter (1923) Sellmeier ($n_D = 2.417$, $B\text{–}G = 0.044$, $\theta_c = 24.4^\circ$).
   - **Moissanite ($\text{6H-SiC}$ & $\text{4H-SiC}$)**: P. T. B. Shaffer (1971) *Applied Optics* uniaxial positive ($n_o = 2.651$, $n_e = 2.691$, $\Delta n = +0.040$, $B\text{–}G = 0.109$, $\theta_c = 22.2^\circ$) with Huygens phase-matched refraction and Poynting walk-off.
   - Additional reference materials: **Cubic Zirconia**, **White Sapphire (Corundum)**, and **SCHOTT N-BK7 Crown Glass**.

4. **Official AGS ASET View & 3D ASET Hemisphere Dome**
   - **Blue ($75^\circ\text{–}90^\circ$)**: Steep camera/observer obstruction (contrast & scintillation arrows).
   - **Red ($45^\circ\text{–}75^\circ$)**: High-angle direct illumination (intense brilliance).
   - **Green ($0^\circ\text{–}45^\circ$)**: Low-angle horizon illumination.
   - **Black / White ($\le 0^\circ$)**: Pavilion light leakage, with live quantitative percentage bars and optional **3D ASET Hemisphere Dome** visualization.

## Running Locally

Double-click `start-server.bat` (or `index.html`), or run:

```powershell
C:\Users\Shvm\AppData\Local\Python\pythoncore-3.14-64\python.exe -m http.server 8791 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8791`.
