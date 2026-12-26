// Help Center content. Add your own entries in the same shape.
const item = (topic, title, text, code = '') => ({ topic, title, text, code });

export const help = [
  // Commands
  item('Git', 'Save and push your changes', 'Stages everything, commits and uploads it. Check git status first so no secret files are included.',
    'git status\ngit add .\ngit commit -m "Describe the change"\ngit push'),
  item('Git', 'Undo the last commit, keep the files', 'Use this only if the commit is not pushed yet.',
    'git reset --soft HEAD~1'),
  item('Docker', 'Build and start the app', 'Rebuilds changed images and runs them in the background.',
    'docker compose up -d --build'),
  item('Docker', 'Read server logs', 'Shows recent lines and keeps following. Press Ctrl + C to stop.',
    'docker compose logs -f --tail 50 server'),
  item('Docker', 'Stop the app', 'Your database stays saved. Adding -v would delete it.',
    'docker compose down'),
  item('Kubernetes', 'See what is running', 'Lists pods in every namespace.',
    'kubectl get pods -A'),
  item('Kubernetes', 'Find why a pod fails', 'Replace the names with yours. The events at the end usually explain the problem.',
    'kubectl describe pod POD_NAME -n NAMESPACE\nkubectl logs POD_NAME -n NAMESPACE --previous'),
  item('Kubernetes', 'Roll back a deployment', 'Returns to the previous version.',
    'kubectl rollout undo deployment/NAME -n NAMESPACE'),
  item('Terraform', 'Create the server', 'Read the plan before you type yes.',
    'terraform init\nterraform plan\nterraform apply'),
  item('Terraform', 'Delete the server', 'Stops charges for resources Terraform created. Data on the server is deleted.',
    'terraform destroy'),

  // Common errors
  item('Errors', 'connect ECONNREFUSED 127.0.0.1:27017', 'MongoDB is not running. In PowerShell as administrator, start the service.',
    'Start-Service MongoDB'),
  item('Errors', 'Missing script: "start"', 'This project uses the dev script instead.',
    'npm run dev'),
  item('Errors', "'vite' is not recognized", 'Packages are not installed in this folder.',
    'npm install\nnpm run dev'),
  item('Errors', 'terraform is not recognized', 'The terminal was opened before the install. Close it and open a new one. In VS Code, restart the whole app.',
    'terraform -version'),
  item('Errors', 'Author identity unknown', 'Git needs your name and email once.',
    'git config --global user.name "Your Name"\ngit config --global user.email "you@example.com"'),
  item('Errors', 'Port is already allocated', 'Another program uses the port. Find the container and stop it, or change the left number in docker-compose.yml.',
    'docker ps'),
  item('Errors', 'AWS session expired', 'Sign in again with the region your project uses.',
    'aws login --region ap-southeast-2'),
  item('Errors', 'A .env file was pushed to GitHub', 'First change every password and key in it. Removing the file does not remove it from old commits.',
    'git rm --cached .env\ngit commit -m "Stop tracking .env"\ngit push'),
];