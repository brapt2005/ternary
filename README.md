# Interactive Ternary Phase Diagram Builder

#### Author:

Vasilios E. Raptis  
  
#### Contact: 

	  vraptis@uoi.gr  
  
**Version**        :   1.0.0  

**Release date**   :   December 29th, 2026  


## 1. Introduction
A lightweight, zero-dependency, browser-based interactive tool for constructing, 
analysing, and exporting **ternary phase diagrams** such as liquid-liquid extrac
tion envelopes, ternary eutectics, and three-component phase equilibria.  

Built with pure HTML5, CSS3, and vanilla JavaScript/SVG, it executes 100% on the 
client's side with no build step or external libraries required.  

Apart from this README, the project contains the following files: the HTML code 
for the page hosting the diagram builder, and the one for the user's guide; the 
.css file where most styles are defined; two JavaScript files (app.js, math.js) 
containing the code that does the drawing and rendering and executes necessary 
mathematical operations; the MIT license text; and the citation details (.cff).  

All files should sit in the same folder of your computer or the server hosting 
your website. Then, all you need to run the simulator, is a decent browser.  

### Repository Structure
        ├── index.html     # Main application interface  
        ├── style.css      # Dark/Light theme styling and layout  
        ├── math.js        # Barycentric coordinates, spline paths, and lever-rule projections  
        ├── app.js         # Interactive state, rendering, validation, and file I/O  
        ├── help.html      # Built-in browser user guide  
        ├── README.md      # Repository documentation  
        ├── CITATION.cff   # Machine-readable citation metadata for GitHub & Zenodo  
        └── LICENSE        # MIT License  

## 2. What You Can Do With It and How 
###  Features 
* **Interactive Plotting & Snapping:** Plot individual composition points,dashed 
tie lines,  smooth binodal spline curves (Catmull-Rom to cubic Bézier), shaded 
multi-phase regions, and draggable text annotations.  
* **Vertex Snapping & Live Dragging:** Clicking within 12 pixels of an existing 
point or curve node automatically snaps to its exact coordinates. Drag points in 
**Point** mode (or hold `Shift` in any mode) to reshape curves, tie-lines, and 
polygons in real time.  
* **Inverse Lever-Rule Calculator:** Click near any tie line in *Lever* mode to 
place a feed mixture point (**M**) and compute exact equilibrium phase fractions 
f<sub>P</sub> and f<sub>Q</sub> dynamically.  
* **Exact Coordinate Entry & Validation:**  Enter numerical % fractions with on-
the-fly 100% sum checking (± 0.1% tolerance) and auto-normalisation, plus spline 
fitting across plotted points.  
* **Multiple Export & Persistence Formats:**
  * **SVG & PNG:** Export crisp vector graphics or high-resolution raster images 
  matching the active Dark or Light theme.  
  * **CSV Import/Export:** Bulk-import or export coordinate tables 
  (`Type,A_pct,B_pct,C_pct`).  
  * **JSON Projects & Built-in Presets:** Save and restore full workspace states 
  (titles, vertex labels, font sizes,  colours, curves, tie-lines, annotations, 
  and lever-rule points), or explore built-in examples.  
* **Privacy & Security Hardened:** Runs completely offline in the user's browser 
as mandated by the `connect-src 'none'` HTML meta tag;  it is also protected by 
HTML/SVG output escaping, strict JSON schema validation, and a Content Security 
Policy.  

### How to Use the Diagram Builder
1. Clone or download this repository.
2. Make sure to have `index.html`, `help.html`, `style.css`, `app.js`, `math.js` 
and `MIT.txt` in the same folder.  
3. Open `index.html` directly in any modern web browser (or host the files on a 
web server).  

### Tool Instructions

* **Point:** Click inside the triangle -or enter exact numbers in Section 2- to 
plot compositions. If entered values do not sum to 100% (within an 0.1% margin), 
a warning prompts you to auto-normalise or edit. 
Click **Connect Plotted Points as Curve** to fit a smooth spline curve through 
all standalone points.  
* **Tie-Line:** Click on two equilibrium boundary points to connect them with a 
dashed tie-line (automatically snaps within 12 px of existing points).  
* **Curve:** Click 3 or more points along a phase boundary, then click on button 
**Complete Smooth Curve** to draw a binodal spline.  
* **Region:** Click 3 or more vertices to outline a single- or multi-phase zone, 
then click **Complete Shaded Region**.  
* **Label:** Enter custom text (e.g., `1-Phase`, `L1 + L2`) and click anywhere 
on the canvas to place an annotation.  
* **Lever:** Click on or near an existing tie-line to place a feed point (**M**) 
and calculate the exact phase split.  
* **Diagram Title, Labels, Text Size & Grid:** Use Section 3 to set the top-left 
diagram title, rename components **A**, **B**, and **C**, switch on/off the 10% 
grid lines, scale diagram text size (*Small*, *Normal*, or *Large*), or pick the 
active **Draw Colour**.  
* **Edit & Undo:** Drag any plotted point, curve node, or region vertex when in 
**Point** mode (or hold `Shift` while dragging in any mode). Text labels can be 
dragged anytime. Press `Ctrl+Z` / `Cmd+Z` (or click **Undo**) to remove the last 
vertex or element.  

## 3. Worked Example (Water - Acetic Acid - Chloroform)

Load this example via **Section 5: Water - Acetic Acid - Chloroform (LLE)**, or 
build it manually:  

1. **Set Labels:** Rename A = `Acetic Acid`, B = `Water`, C = `Chloroform`.  
2. **Plot the Binodal Curve:** In **Point** mode, enter the 5 points shown below 
in Section 2 entry form, and click **Connect Plotted Points as Curve**:  

        |(a)| (b) | (c) | (d) | (e)                          |
        |---|-----|-----|-----|------------------------------|
        | 1 |  0  | 98  |  2  | Water-rich binary limit      |
        | 2 | 25  | 65  | 10  | Water-rich branch            |
        | 3 | 42  | 33  | 25  | Near plait point             |
        | 4 | 22  |  8  | 70  | Chloroform-rich branch       |
        | 5 |  0  |  1  | 99  | Chloroform-rich binary limit |

(a) Point;  
(b) Acetic Acid (A%);  
(c) Water (B%);  
(d) Chloroform (C%);  
(e) Notes  

3. **Add a Tie-Line:** Switch to **Tie-Line** mode and link Point 2 to Point 4 
(`(25, 65, 10)` to `(22, 8, 70)`).  
4. **Calculate Lever Rule:** Switch to **Lever** mode and click near the middle 
of your tie-line to inspect the exact split between the aqueous (P1) and organic 
(P2) phases.  

## 4. A glance at the underlying theory

A **ternary phase diagram** represents the phase behaviour of a three-component 
mixture (**A**, **B**, **C**) at constant temperature and pressure conditions on 
an equilateral triangle:  

* **Vertices (100% Pure):** Top = 100% A, Bottom-Left = 100% B, Bottom-Right = 
100% C.  
* **Edges (Binary Mixtures):** Each side represents a two-component system where 
the opposite vertex component is 0%.  
* **Composition Constraint:** Every interior point satisfies A% + B% + C% = 100%  
* **Reading Grid Lines:** Constant **A**-fraction lines run horizontally (ticks 
on left edge); constant **B**-fraction lines run parallel to the right edge with
corresponding ticks on base; and constant **C**-fractuib lines run parallel to 
the left edge (ticks on right edge).  
* **Tie-Lines & Inverse Lever Rule:** Inside a two-phase immiscibility envelope, 
a tie-line connects two equilibrium phases, **P** and **Q**. For an overall feed
mixture **M** lying on that tie-line, the corresponding phase fractions are 
inversely proportional to segment lengths:  

        P fraction = |MP|/|PQ|
        Q fraction = |QM|/|PQ|

## 5. How to cite 
Please cite as follows: 
```
Vasilios Raptis (2026), 
Interactive Ternary Phase Diagram Builder, 
https://github.com/brapt2005/ternary (accessed on: ... \<insert date\> ...)
```
or use the metadata in [`CITATION.cff`](CITATION.cff) 

## 6. Legal stuff, etc.
This program implements an interactive tool to build phase diagrams for ternary 
systems. It is freely distributed under the MIT license.  

### License

Copyright (c) 2026 Vasilios E. Raptis <vraptis@uoi.gr>  

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


