import { Switch, Route } from "wouter";
import Home from "./pages/Home";
import Rig from "./pages/Rig";

function App() {
  return (
    <Switch>
      <Route path="/rig" component={Rig} />
      <Route path="/" component={Home} />
    </Switch>
  );
}

export default App;
