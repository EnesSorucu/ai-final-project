# Smart Route Navigator: Turkey Edition 🇹🇷

A web-based AI application that visualizes the shortest path between cities in Turkey using **Dijkstra's Algorithm**. This project demonstrates graph theory concepts on an interactive **Leaflet.js** map.

## 🚀 Features

- **Interactive Map:** Built with Leaflet.js, featuring a custom graph of Turkish cities.
- **Dijkstra's Algorithm:** Calculates the shortest path based on weighted edges (travel time in hours).
- **Advanced Visualization:**
  - **Ghost Roads:** Displays the entire available network with faint lines.
  - **Active Path:** Highlights the calculated optimal route with a bold, distinct color.
- **Dynamic Sidebar:**
  - Shows real-time total duration and stop count.
  - Provides step-by-step navigation instructions.
  - Expandable/Collapsible details sections.
- **Responsive Design:** Clean and modern UI with a scrollable sidebar.

## 🛠️ Tech Stack

- **Frontend:** HTML5, CSS3, JavaScript (ES6+)
- **Mapping Library:** [Leaflet.js](https://leafletjs.com/)
- **Data Format:** JSON (Graph representation with Nodes & Edges)

## 📂 Project Structure

- `index.html` → Main application entry point.
- `style.css` → Styling for the map, sidebar, and responsive layout.
- `script.js` → Map rendering, visualization logic, and UI interactions.
- `dijkstra.js` → Core implementation of Dijkstra's Shortest Path Algorithm.
- `graph-data.json` → Dataset containing city nodes, edge weights (hours), and coordinates.

## ⚙️ How to Run Locally

Due to browser security policies (CORS), this project **cannot** be run by simply double-clicking `index.html`. You must serve it via a local server.

### Option 1: VS Code (Recommended)
1. Open the project folder in **Visual Studio Code**.
2. Install the **"Live Server"** extension.
3. Right-click on `index.html` and select **"Open with Live Server"**.

### Option 2: Python
If you have Python installed, run the following command in the project terminal:

```bash
# Python 3
python -m http.server 8000